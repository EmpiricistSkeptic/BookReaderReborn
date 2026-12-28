
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL } from "../constants/api";
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  saveAuthTokens,
} from "./authStorage";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type UploadProgressCallback = (progress: number) => void;

type RefreshResult =
  | { status: "ok"; access: string }
  | { status: "invalid" }
  | { status: "unavailable" };

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  payload?: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.payload = payload;

    if (
      payload &&
      typeof payload === "object" &&
      "code" in payload &&
      typeof (payload as { code?: unknown }).code === "string"
    ) {
      this.code = (payload as { code: string }).code;
    }

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const PUBLIC_AUTH_ENDPOINTS = new Set([
  "/auth/register/",
  "/auth/login/",
  "/auth/google/",
  "/auth/refresh/",
  "/auth/logout/",
]);

const API_REQUEST_TIMEOUT = 90_000;
const FLASHLINGO_TRANSFER_REQUEST_TIMEOUT = 120_000;
const REFRESH_REQUEST_TIMEOUT = 90_000;
const UPLOAD_REQUEST_TIMEOUT = 120_000;

// ============================================================
// UNAUTHORIZED HANDLER
// ============================================================

type UnauthorizedHandler = () => void;

let onUnauthorized: UnauthorizedHandler | null = null;
let refreshPromise: Promise<RefreshResult> | null = null;

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null
): void {
  onUnauthorized = handler;
}

function isInvalidGoogleToken(responseText: string): boolean {
  try {
    const errorData = JSON.parse(responseText);
    return errorData.code === "invalid_google_token";
  } catch {
    return false;
  }
}

// ============================================================
// FETCH WITH TIMEOUT
// ============================================================

interface ApiResponseData {
  status: number;
  text: string;
}

async function fetchWithTimeout(
  url: string,
  config: RequestInit,
  timeoutMs: number
): Promise<ApiResponseData> {
  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...config,
      signal: controller.signal,
    });

    const text = await response.text();

    return {
      status: response.status,
      text,
    };
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("Request timed out.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================
// TOKEN REFRESH
// ============================================================

async function performTokenRefresh(): Promise<RefreshResult> {
  try {
    const refreshToken = await getRefreshToken();

    if (!refreshToken) {
      return { status: "invalid" };
    }

    const response = await fetchWithTimeout(
      `${BASE_URL}/auth/refresh/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          refresh: refreshToken,
        }),
      },
      REFRESH_REQUEST_TIMEOUT
    );

    if (response.status === 400 || response.status === 401) {
      return { status: "invalid" };
    }

    if (response.status < 200 || response.status >= 300) {
      return { status: "unavailable" };
    }

    const data = JSON.parse(response.text);

    if (
      typeof data?.access !== "string" ||
      typeof data?.refresh !== "string"
    ) {
      return { status: "unavailable" };
    }

    await saveAuthTokens(data.access, data.refresh);

    return {
      status: "ok",
      access: data.access,
    };
  } catch (error) {
    console.error("[AUTH] Refresh network/error:", error);
    return { status: "unavailable" };
  }
}

async function requestNewAccessToken(
  usedAccessToken: string | null
): Promise<RefreshResult> {
  try {
    const currentAccessToken = await getAccessToken();

    // Another request may have already refreshed the token.
    if (
      currentAccessToken &&
      currentAccessToken !== usedAccessToken
    ) {
      return {
        status: "ok",
        access: currentAccessToken,
      };
    }

    // The session may have been cleared while this request was pending.
    if (!currentAccessToken && usedAccessToken) {
      return { status: "invalid" };
    }

    if (refreshPromise) {
      return refreshPromise;
    }

    const currentRefreshPromise = performTokenRefresh();
    refreshPromise = currentRefreshPromise;

    try {
      return await currentRefreshPromise;
    } finally {
      if (refreshPromise === currentRefreshPromise) {
        refreshPromise = null;
      }
    }
  } catch (error) {
    console.error("[AUTH] Failed to obtain new access token:", error);
    return { status: "unavailable" };
  }
}

// ============================================================
// XHR UPLOAD WITH REAL PROGRESS
// ============================================================

function sendUploadRequest(
  endpoint: string,
  method: HttpMethod,
  headers: HeadersInit,
  body: FormData,
  onUploadProgress: UploadProgressCallback
): Promise<ApiResponseData> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open(method, `${BASE_URL}${endpoint}`);

    xhr.timeout = UPLOAD_REQUEST_TIMEOUT;

    Object.entries(headers as Record<string, string>).forEach(
      ([key, value]) => {
        xhr.setRequestHeader(key, value);
      }
    );

    xhr.upload.onprogress = (event: ProgressEvent) => {
      if (!event.lengthComputable || event.total <= 0) {
        return;
      }

      const progress = Math.round(
        (event.loaded / event.total) * 100
      );

      // Оставляем 100% до фактического успешного ответа сервера.
      onUploadProgress(Math.min(progress, 99));
    };

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        text: xhr.responseText || "",
      });
    };

    xhr.onerror = () => {
      reject(
        new Error("Network error. Please check your internet connection.")
      );
    };

    xhr.ontimeout = () => {
      reject(new Error("Request timed out."));
    };

    xhr.onabort = () => {
      reject(new Error("Upload was cancelled."));
    };

    xhr.send(body);
  });
}

// ============================================================
// MAIN API REQUEST
// ============================================================

export async function apiRequest<T>(
  endpoint: string,
  method: HttpMethod = "GET",
  body?: object | FormData,
  extraHeaders: HeadersInit = {},
  retry = true,
  onUploadProgress?: UploadProgressCallback,
  timeoutMs: number = API_REQUEST_TIMEOUT
): Promise<T | null> {
  const isPublicAuthEndpoint = PUBLIC_AUTH_ENDPOINTS.has(endpoint);

  const token = isPublicAuthEndpoint
    ? null
    : await getAccessToken();

  const headers: HeadersInit = {
    ...(body instanceof FormData
      ? {}
      : { "Content-Type": "application/json" }),
    ...(token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {}),
    ...extraHeaders,
  };

  let responseStatus: number;
  let responseText: string;

  try {
    // Для FormData с callback используем XHR,
    // чтобы получать реальный прогресс отправки файла.
    if (body instanceof FormData && onUploadProgress) {
      const uploadResponse = await sendUploadRequest(
        endpoint,
        method,
        headers,
        body,
        onUploadProgress
      );

      responseStatus = uploadResponse.status;
      responseText = uploadResponse.text;
    } else {
      // Все остальные запросы продолжают использовать fetch.
      const config: RequestInit = {
        method,
        headers,
      };

      if (body) {
        if (body instanceof FormData) {
          config.body = body;
        } else {
          config.body = JSON.stringify(body);
        }
      }

      const response = await fetchWithTimeout(
        `${BASE_URL}${endpoint}`,
        config,
        timeoutMs
      );

      responseStatus = response.status;
      responseText = response.text;
    }
  } catch (error) {
    console.error("[API] Network error:", error);

    throw new Error(
      error instanceof Error &&
        error.message === "Upload was cancelled."
        ? error.message
        : error instanceof Error &&
          error.message === "Request timed out."
          ? error.message
          : "Network error. Please check your internet connection."
    );
  }

  // ============================================
  // ACCESS TOKEN EXPIRED
  // ============================================

  if (
    responseStatus === 401 &&
    retry &&
    !isPublicAuthEndpoint &&
    !isInvalidGoogleToken(responseText)
  ) {
    const refreshResult = await requestNewAccessToken(token);

    if (refreshResult.status === "ok") {
      // При повторной загрузке начинаем отсчёт заново.
      onUploadProgress?.(0);

      return apiRequest<T>(
        endpoint,
        method,
        body,
        extraHeaders,
        false,
        onUploadProgress,
        timeoutMs
      );
    }

    if (refreshResult.status === "unavailable") {
      throw new Error("AUTH_REFRESH_UNAVAILABLE");
    }

    try {
      await Promise.all([
        clearAuthTokens(),
        AsyncStorage.removeItem("user"),
      ]);
    } catch (error) {
      console.error("[AUTH] Failed to clear expired session:", error);
    }

    onUnauthorized?.();

    throw new Error("SESSION_EXPIRED");
  }

  // ============================================
  // ERROR HANDLING
  // ============================================

  if (responseStatus < 200 || responseStatus >= 300) {
    let errorMessage =
      responseText || `Server error (${responseStatus})`;
    let errorPayload: unknown = null;

    try {
      const errorData = JSON.parse(responseText);
      errorPayload = errorData;

      errorMessage =
        errorData.message ??
        errorData.error ??
        errorData.detail ??
        JSON.stringify(errorData);
    } catch {
      // Ответ сервера не является JSON.
    }

    throw new ApiRequestError(
      typeof errorMessage === "string"
        ? errorMessage
        : String(errorMessage),
      responseStatus,
      errorPayload
    );
  }

  // Сервер подтвердил успешное завершение загрузки.
  if (body instanceof FormData && onUploadProgress) {
    onUploadProgress(100);
  }

  if (!responseText) {
    return null;
  }

  try {
    return JSON.parse(responseText) as T;
  } catch {
    throw new Error("Invalid server response.");
  }
}

// ============================================================
// FLASHLINGO INTEGRATION
// ============================================================

export interface FlashLingoStatusResponse {
  connected: boolean;
  connected_at?: string | null;
}

export interface FlashLingoConnectResponse {
  connected: boolean;
}

export interface FlashLingoDuplicateEntry {
  text?: string;
  translations?: string[];
}

export interface FlashLingoTransferRequest {
  book_id: number;
  word: string;
  request_id: string;
  allow_duplicate: boolean;
}

export interface FlashLingoTransferSuccess {
  status?: string;
  translation_id?: number;
  flashlingo_flashcard_id?: number | null;
  flashcard?: {
    id?: number;
    text?: string;
    translations?: string[];
  };
  category?: {
    id?: number;
    name?: string;
  };
  language_pair?: {
    learning_language?: string;
    native_language?: string;
  };
}

export interface FlashLingoDictionaryTransferRequest {
  translation_id: number;
  request_id: string;
  allow_duplicate: boolean;
}

export interface FlashLingoDictionaryStatusResponse {
  transferred_translation_ids: number[];
}

export async function getFlashLingoStatus(): Promise<FlashLingoStatusResponse | null> {
  return apiRequest<FlashLingoStatusResponse>(
    "/integrations/flashlingo/status/",
    "GET"
  );
}

export async function connectFlashLingo(): Promise<FlashLingoConnectResponse | null> {
  return apiRequest<FlashLingoConnectResponse>(
    "/integrations/flashlingo/connect/",
    "POST"
  );
}

export async function disconnectFlashLingo(): Promise<FlashLingoConnectResponse | null> {
  return apiRequest<FlashLingoConnectResponse>(
    "/integrations/flashlingo/connect/",
    "DELETE"
  );
}

export async function transferFlashLingoWord(
  payload: FlashLingoTransferRequest
): Promise<FlashLingoTransferSuccess | null> {
  return apiRequest<FlashLingoTransferSuccess>(
    "/integrations/flashlingo/words/",
    "POST",
    payload,
    {},
    true,
    undefined,
    FLASHLINGO_TRANSFER_REQUEST_TIMEOUT
  );
}

export async function transferFlashLingoDictionaryEntry(
  payload: FlashLingoDictionaryTransferRequest
): Promise<FlashLingoTransferSuccess | null> {
  return apiRequest<FlashLingoTransferSuccess>(
    "/integrations/flashlingo/dictionary/",
    "POST",
    payload,
    {},
    true,
    undefined,
    FLASHLINGO_TRANSFER_REQUEST_TIMEOUT
  );
}

const FLASHLINGO_STATUS_BATCH_SIZE = 100;

export async function getFlashLingoDictionaryStatus(
  translationIds: number[]
): Promise<FlashLingoDictionaryStatusResponse> {
  const uniqueIds = Array.from(
    new Set(
      translationIds.filter(
        (id) => Number.isInteger(id) && id > 0
      )
    )
  );

  if (uniqueIds.length === 0) {
    return { transferred_translation_ids: [] };
  }

  const transferred = new Set<number>();
  for (
    let offset = 0;
    offset < uniqueIds.length;
    offset += FLASHLINGO_STATUS_BATCH_SIZE
  ) {
    const batch = uniqueIds.slice(
      offset,
      offset + FLASHLINGO_STATUS_BATCH_SIZE
    );
    const query = batch.join(",");
    const response = await apiRequest<FlashLingoDictionaryStatusResponse>(
      `/integrations/flashlingo/dictionary/status/?translation_ids=${query}`,
      "GET"
    );
    if (response?.transferred_translation_ids) {
      for (const id of response.transferred_translation_ids) {
        if (Number.isInteger(id) && id > 0) {
          transferred.add(id);
        }
      }
    }
  }

  return { transferred_translation_ids: Array.from(transferred).sort((a, b) => a - b) };
}
