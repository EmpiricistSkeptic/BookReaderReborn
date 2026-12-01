
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const AUTH_TOKENS_KEY = "booklingo.auth_tokens";

const LEGACY_ACCESS_KEY = "accessToken";
const LEGACY_REFRESH_KEY = "refreshToken";

const LEGACY_TOKEN_KEYS = [
  LEGACY_ACCESS_KEY,
  LEGACY_REFRESH_KEY,
];

export interface AuthTokens {
  access: string | null;
  refresh: string | null;
}

let migrationPromise: Promise<void> | null = null;

function isAuthTokens(value: unknown): value is AuthTokens {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const tokens = value as Record<string, unknown>;

  return (
    (typeof tokens.access === "string" || tokens.access === null) &&
    (typeof tokens.refresh === "string" || tokens.refresh === null)
  );
}

// ============================================================
// LEGACY TOKEN MIGRATION
// ============================================================

async function migrateLegacyTokens(): Promise<void> {
  const secureValue = await SecureStore.getItemAsync(AUTH_TOKENS_KEY);

  // A valid SecureStore entry means migration has already completed.
  if (secureValue !== null) {
    try {
      const parsed: unknown = JSON.parse(secureValue);

      if (isAuthTokens(parsed)) {
        await AsyncStorage.multiRemove(LEGACY_TOKEN_KEYS);
        return;
      }
    } catch {
      // Recover from an invalid or corrupted SecureStore entry.
    }

    await SecureStore.deleteItemAsync(AUTH_TOKENS_KEY);
  }

  // Read the old plaintext tokens from AsyncStorage.
  const legacyEntries = await AsyncStorage.multiGet(
    LEGACY_TOKEN_KEYS
  );

  const legacyAccessToken =
    legacyEntries.find(([key]) => key === LEGACY_ACCESS_KEY)?.[1] ?? null;

  const legacyRefreshToken =
    legacyEntries.find(([key]) => key === LEGACY_REFRESH_KEY)?.[1] ?? null;

  // Store the tokens securely before deleting the old entries.
  if (legacyAccessToken || legacyRefreshToken) {
    const tokens: AuthTokens = {
      access: legacyAccessToken,
      refresh: legacyRefreshToken,
    };

    await SecureStore.setItemAsync(
      AUTH_TOKENS_KEY,
      JSON.stringify(tokens)
    );
  }

  await AsyncStorage.multiRemove(LEGACY_TOKEN_KEYS);
}

async function ensureLegacyTokenMigration(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = migrateLegacyTokens();
  }

  const currentMigration = migrationPromise;

  try {
    await currentMigration;
  } catch (error) {
    if (migrationPromise === currentMigration) {
      migrationPromise = null;
    }

    throw error;
  }
}

// ============================================================
// AUTH TOKEN STORAGE
// ============================================================

export async function getAuthTokens(): Promise<AuthTokens> {
  await ensureLegacyTokenMigration();

  const storedValue = await SecureStore.getItemAsync(AUTH_TOKENS_KEY);

  if (!storedValue) {
    return {
      access: null,
      refresh: null,
    };
  }

  try {
    const parsed: unknown = JSON.parse(storedValue);

    if (isAuthTokens(parsed)) {
      return parsed;
    }
  } catch {
    // Clear an invalid stored value below.
  }

  await SecureStore.deleteItemAsync(AUTH_TOKENS_KEY);

  return {
    access: null,
    refresh: null,
  };
}

export async function getAccessToken(): Promise<string | null> {
  const tokens = await getAuthTokens();
  return tokens.access;
}

export async function getRefreshToken(): Promise<string | null> {
  const tokens = await getAuthTokens();
  return tokens.refresh;
}

export async function saveAuthTokens(
  access: string,
  refresh: string
): Promise<void> {
  await ensureLegacyTokenMigration();

  const tokens: AuthTokens = {
    access,
    refresh,
  };

  // Both tokens are saved in one SecureStore entry.
  await SecureStore.setItemAsync(
    AUTH_TOKENS_KEY,
    JSON.stringify(tokens)
  );
}

export async function clearAuthTokens(): Promise<void> {
  try {
    await ensureLegacyTokenMigration();
  } catch (error) {
    console.error("[AUTH STORAGE] Migration before cleanup failed:", error);
  }

  await Promise.all([
    SecureStore.deleteItemAsync(AUTH_TOKENS_KEY),
    AsyncStorage.multiRemove(LEGACY_TOKEN_KEYS),
  ]);
}
