
import { apiRequest } from "./apiService";
import { AuthService } from "react-native-nitro-auth";

const AUTH_ENDPOINT = "/auth/";

interface AuthResponse {
  user: unknown;
  access: string;
  refresh: string;
  message: string;
}

interface GoogleLinkResponse {
  user: unknown;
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

// ============================================================
// GOOGLE CREDENTIAL
// ============================================================

async function getGoogleCredential() {
  try {
    return await AuthService.getCredential("google", {
      forceAccountPicker: true,
    });
  } catch (error) {
    const details = error as {
      code?: string;
      operation?: string;
      underlyingMessage?: string;
    };

    console.error("[Google Native Auth Error]", {
      name: error instanceof Error ? error.name : typeof error,
      message: error instanceof Error ? error.message : String(error),
      code: details?.code,
      operation: details?.operation,
      underlyingMessage: details?.underlyingMessage,
    });

    throw error;
  }
}

// ============================================================
// REGISTER
// ============================================================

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

// ============================================================
// LOGIN
// ============================================================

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

// ============================================================
// GOOGLE LOGIN
// ============================================================

export async function loginWithGoogle(): Promise<AuthResponse> {
  const credential = await getGoogleCredential();

  const data = await apiRequest<any>(
    `${AUTH_ENDPOINT}google/`,
    "POST",
    {
      id_token: credential.idToken,
      nonce: credential.nonce,
    }
  );

  if (!data?.tokens?.access || !data?.tokens?.refresh) {
    throw new Error("Invalid Google authentication response");
  }

  return {
    user: data.user,
    access: data.tokens.access,
    refresh: data.tokens.refresh,
    message: data.message,
  };
}

// ============================================================
// GOOGLE ACCOUNT LINKING
// ============================================================

export async function linkGoogleAccount(): Promise<GoogleLinkResponse> {
  const credential = await getGoogleCredential();

  const data = await apiRequest<any>(
    `${AUTH_ENDPOINT}google/link/`,
    "POST",
    {
      id_token: credential.idToken,
      nonce: credential.nonce,
    }
  );

  if (!data?.user) {
    throw new Error("Invalid Google account linking response");
  }

  return {
    user: data.user,
    message: data.message,
  };
}

// ============================================================
// LOGOUT
// ============================================================

export async function logoutUser(refresh: string): Promise<void> {
  await apiRequest(
    `${AUTH_ENDPOINT}logout/`,
    "POST",
    { refresh }
  );
}
