import { apiRequest } from "./apiService";
import AsyncStorage from "@react-native-async-storage/async-storage";

const AUTH_ENDPOINT = "/auth/";

interface AuthResponse {
  user: unknown;
  access: string;
  refresh: string;
  message: string;
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData {
  username: string;
  password: string;
  email: string;
}

export async function registerUser(
  userData: RegisterData
): Promise<AuthResponse> {
  const data = await apiRequest<any>(
    `${AUTH_ENDPOINT}register/`,
    "POST",
    userData
  );

  return {
    user: data.user,
    access: data.tokens.access,
    refresh: data.tokens.refresh,
    message: data.message,
  };
}

export async function loginUser(
  credentials: LoginCredentials
): Promise<AuthResponse> {
  const data = await apiRequest<any>(
    `${AUTH_ENDPOINT}login/`,
    "POST",
    credentials
  );

  return {
    user: data.user,
    access: data.tokens.access,
    refresh: data.tokens.refresh,
    message: data.message,
  };
}

interface TokenPair {
  access: string;
  refresh: string;
}

export async function refreshTokenService(
  refresh: string
): Promise<TokenPair> {
  const data = await apiRequest<TokenPair>(
    `${AUTH_ENDPOINT}refresh/`,
    "POST",
    { refresh }
  );

  if (!data?.access || !data?.refresh) {
    throw new Error("Invalid refresh response");
  }

  await AsyncStorage.multiSet([
    ["accessToken", data.access],
    ["refreshToken", data.refresh],
  ]);

  return {
    access: data.access,
    refresh: data.refresh,
  };
}