
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL } from "../constants/api";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type UploadProgressCallback = (progress: number) => void;

// ============================================================
// UNAUTHORIZED HANDLER
// ============================================================

type UnauthorizedHandler = () => void;

let onUnauthorized: UnauthorizedHandler | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null
): void {
  onUnauthorized = handler;
}

async function performTokenRefresh(): Promise<string | null> {
  console.log("[AUTH] Starting token refresh...");

  const refreshToken = await AsyncStorage.getItem("refreshToken");

  if (!refreshToken) {
    console.log("[AUTH] Refresh token not found in AsyncStorage");
    return null;
  }

  console.log("[AUTH] Refresh token found, sending refresh request...");

  try {
    const response = await fetch(`${BASE_URL}/auth/refresh/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        refresh: refreshToken,
      }),
    });

    console.log("[AUTH] Refresh HTTP status:", response.status);

    if (!response.ok) {
      console.log("[AUTH] Refresh request failed");
      return null;
    }

    const data = await response.json();

    console.log(
      "[AUTH] Refresh response:",
      "access:",
      !!data.access,
      "refresh:",
      !!data.refresh
    );

    if (!data.access || !data.refresh) {
      console.log(
        "[AUTH] Refresh response is missing access or refresh token"
      );
      return null;
    }

    await AsyncStorage.multiSet([
      ["accessToken", data.access],
      ["refreshToken", data.refresh],
    ]);

    console.log("[AUTH] New access + refresh tokens saved");

    return data.access;
  } catch (error) {
    console.error("[AUTH] Refresh network/error:", error);
    return null;
  }
}

async function requestNewAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    console.log("[AUTH] Refresh already in progress, waiting...");
    return refreshPromise;
  }

  refreshPromise = performTokenRefresh();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

// ============================================================
// XHR UPLOAD WITH REAL PROGRESS
// ============================================================

interface UploadResponse {
  status: number;
  text: string;
}

function sendUploadRequest(
  endpoint: string,
  method: HttpMethod,
  headers: HeadersInit,
  body: FormData,
  onUploadProgress: UploadProgressCallback
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open(method, `${BASE_URL}${endpoint}`);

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
  onUploadProgress?: UploadProgressCallback
): Promise<T | null> {
  let token = await AsyncStorage.getItem("accessToken");

  console.log(
    `[API] ${method} ${endpoint}`,
    "hasAccessToken:",
    !!token,
    "retry:",
    retry
  );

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

      const response = await fetch(`${BASE_URL}${endpoint}`, config);

      responseStatus = response.status;
      responseText = await response.text();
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

  console.log(`[API] ${method} ${endpoint} → ${responseStatus}`);

  // ============================================
  // ACCESS TOKEN EXPIRED
  // ============================================

  if (
    responseStatus === 401 &&
    retry &&
    endpoint !== "/auth/refresh/"
  ) {
    console.log("[AUTH] Access token rejected (401)");
    console.log("[AUTH] Access expired, attempting refresh...");

    const newAccessToken = await requestNewAccessToken();

    if (newAccessToken) {
      console.log(
        "[AUTH] Token refresh successful, retrying original request:",
        endpoint
      );

      // При повторной загрузке начинаем отсчёт заново.
      onUploadProgress?.(0);

      return apiRequest<T>(
        endpoint,
        method,
        body,
        extraHeaders,
        false,
        onUploadProgress
      );
    }

    console.log("[AUTH] Refresh failed — session expired");
    console.log("[AUTH] Clearing user session...");

    await AsyncStorage.multiRemove([
      "user",
      "accessToken",
      "refreshToken",
    ]);

    console.log("[AUTH] AsyncStorage session data cleared");
    console.log("[AUTH] Calling unauthorized handler");

    onUnauthorized?.();

    throw new Error("SESSION_EXPIRED");
  }

  // ============================================
  // ERROR HANDLING
  // ============================================

  if (responseStatus < 200 || responseStatus >= 300) {
    console.log(
      `[API] Request failed: ${method} ${endpoint} → ${responseStatus}`
    );

    let errorMessage =
      responseText || `Server error (${responseStatus})`;

    try {
      const errorData = JSON.parse(responseText);

      errorMessage =
        errorData.error ??
        errorData.detail ??
        JSON.stringify(errorData);
    } catch {
      // Ответ сервера не является JSON.
    }

    throw new Error(errorMessage);
  }

  // Сервер подтвердил успешное завершение загрузки.
  if (body instanceof FormData && onUploadProgress) {
    onUploadProgress(100);
  }

  if (!responseText) {
    console.log(`[API] ${method} ${endpoint} → empty response`);
    return null;
  }

  console.log(`[API] ${method} ${endpoint} → success`);

  return JSON.parse(responseText) as T;
}
