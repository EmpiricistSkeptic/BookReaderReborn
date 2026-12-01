
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  loginUser,
  registerUser,
  loginWithGoogle,
  logoutUser,
} from "../services/authService";

import {
  clearAuthTokens,
  getAuthTokens,
  getRefreshToken,
  saveAuthTokens,
} from "../services/authStorage";

import { setUnauthorizedHandler } from "../services/apiService";

type LanguageCode = 'ru' | 'en' | 'es' | 'fr' | 'de' | 'zh' | 'ja' | 'id';
type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

interface UserProfile {
  native_language?: LanguageCode;
  language_to_learn?: LanguageCode;
  current_level?: CefrLevel;
  avatar?: string | null;
  reading_font_size?: number;
  reading_theme?: 'light' | 'sepia' | 'dark';
  [key: string]: unknown;
}

interface User {
  id: number | string;
  username: string;
  email?: string;
  profile?: UserProfile;
  [key: string]: unknown;
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData {
  username: string;
  email: string;
  password: string;
}

interface AuthResult {
  success: boolean;
  message: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  signIn: (credentials: LoginCredentials) => Promise<AuthResult>;
  signUp: (userData: RegisterData) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // ============================================================
  // RESTORE SESSION
  // ============================================================

  useEffect(() => {
    async function restoreSession() {
      try {
        const [tokens, storedUser] = await Promise.all([
          getAuthTokens(),
          AsyncStorage.getItem("user"),
        ]);

        if (tokens.access && tokens.refresh && storedUser) {
          try {
            setUser(JSON.parse(storedUser) as User);
          } catch {
            await Promise.all([
              clearAuthTokens(),
              AsyncStorage.removeItem("user"),
            ]);
          }
        } else {
          // Remove incomplete or outdated local session data.
          await Promise.all([
            clearAuthTokens(),
            AsyncStorage.removeItem("user"),
          ]);
        }
      } catch (error) {
        console.error("Failed to restore session:", error);
      } finally {
        setIsLoading(false);
      }
    }

    restoreSession();
  }, []);

  // ============================================================
  // AUTOMATIC LOGOUT AFTER SESSION EXPIRATION
  // ============================================================

  useEffect(() => {
    function handleUnauthorized() {
      setUser(null);
      // ApiService already clears the local tokens.
    }

    setUnauthorizedHandler(handleUnauthorized);

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  // ============================================================
  // SAVE AUTH DATA
  // ============================================================

  async function saveAuthData(
    userData: User,
    access: string,
    refresh: string
  ) {
    // Secure tokens are stored before updating React state.
    await saveAuthTokens(access, refresh);

    await AsyncStorage.setItem(
      "user",
      JSON.stringify(userData)
    );

    setUser(userData);
  }

  // ============================================================
  // REGISTER
  // ============================================================

  async function signUp(userData: RegisterData): Promise<AuthResult> {
    const { user, access, refresh, message } = await registerUser(userData);

    await saveAuthData(user as User, access, refresh);

    return {
      success: true,
      message,
    };
  }

  // ============================================================
  // LOGIN
  // ============================================================

  async function signIn(credentials: LoginCredentials): Promise<AuthResult> {
    const { user, access, refresh, message } = await loginUser(credentials);

    await saveAuthData(user as User, access, refresh);

    return {
      success: true,
      message,
    };
  }

  // ============================================================
  // GOOGLE LOGIN
  // ============================================================

  async function signInWithGoogle(): Promise<AuthResult> {
    const { user, access, refresh, message } = await loginWithGoogle();

    await saveAuthData(user as User, access, refresh);

    return {
      success: true,
      message,
    };
  }

  // ============================================================
  // LOGOUT
  // ============================================================

  async function signOut(): Promise<void> {
    // Clear the UI immediately.
    setUser(null);

    let refreshToken: string | null = null;

    try {
      refreshToken = await getRefreshToken();
    } catch (error) {
      console.error("[AUTH] Failed to read refresh token for logout:", error);
    }

    // Server-side logout is best-effort.
    // Local logout must not depend on server availability.
    if (refreshToken) {
      void logoutUser(refreshToken).catch((error) => {
        console.warn("[AUTH] Server logout failed:", error);
      });
    }

    await Promise.all([
      clearAuthTokens(),
      AsyncStorage.removeItem("user"),
    ]);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        signIn,
        signUp,
        signOut,
        signInWithGoogle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
