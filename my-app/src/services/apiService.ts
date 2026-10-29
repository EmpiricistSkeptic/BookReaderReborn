import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL } from "../constants/api";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// ============================================================
// UNAUTHORIZED HANDLER
// ============================================================
// AuthContext регистрирует здесь колбэк при монтировании.
// Когда refresh token тоже оказывается недействителен,
// apiRequest не просто чистит AsyncStorage — он ещё и
// уведомляет AuthContext, чтобы React-состояние (isAuthenticated)
// обновилось и навигатор сам переключился на экран логина.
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
  // Если refresh уже выполняется — не запускаем второй.
  if (refreshPromise) {
    console.log("[AUTH] Refresh already in progress, waiting...");
    return refreshPromise;
  }

  // Первый запрос становится владельцем refresh.
  refreshPromise = performTokenRefresh();

  try {
    return await refreshPromise;
  } finally {
    // После завершения можно будет делать следующий refresh.
    refreshPromise = null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  method: HttpMethod = "GET",
  body?: object | FormData,
  extraHeaders: HeadersInit = {},
  retry = true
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

  let response: Response;

  try {
    response = await fetch(`${BASE_URL}${endpoint}`, config);
  } catch (error) {
    console.error("[API] Network error:", error);
    throw new Error("Network error. Please check your internet connection.");
  }

  console.log(`[API] ${method} ${endpoint} → ${response.status}`);

  // ============================================
  // ACCESS TOKEN EXPIRED
  // ============================================
  if (
    response.status === 401 &&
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

      // Access token успешно обновлён — повторяем исходный запрос
      // один раз (retry = false, чтобы не уйти в бесконечный цикл).
      return apiRequest<T>(
        endpoint,
        method,
        body,
        extraHeaders,
        false
      );
    }

    console.log("[AUTH] Refresh failed — session expired");
    console.log("[AUTH] Clearing user session...");

    // Refresh token тоже недействителен — сессия действительно
    // закончилась. Чистим хранилище.
    await AsyncStorage.multiRemove([
      "user",
      "accessToken",
      "refreshToken",
    ]);

    console.log("[AUTH] AsyncStorage session data cleared");
    console.log("[AUTH] Calling unauthorized handler");

    // Уведомляем AuthContext, чтобы isAuthenticated стал false
    // и навигатор сам переключился на экран логина.
    onUnauthorized?.();

    throw new Error("SESSION_EXPIRED");
  }

  const responseText = await response.text();

  if (!response.ok) {
    console.log(
      `[API] Request failed: ${method} ${endpoint} → ${response.status}`
    );

    try {
      const errorData = JSON.parse(responseText);

      throw new Error(
        errorData.error ??
          errorData.detail ??
          JSON.stringify(errorData)
      );
    } catch {
      throw new Error(
        responseText || `Server error (${response.status})`
      );
    }
  }

  if (!responseText) {
    console.log(`[API] ${method} ${endpoint} → empty response`);
    return null;
  }

  console.log(`[API] ${method} ${endpoint} → success`);

  return JSON.parse(responseText) as T;
}