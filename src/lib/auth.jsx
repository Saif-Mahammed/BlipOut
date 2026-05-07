/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { STORAGE_KEYS, normalizeRole } from "@/lib/app-config";
import {
  loginWithPassword,
  loginWithPhoneOtp,
  logoutSession,
  registerWithPassword,
  registerWithPhoneOtp,
} from "@/lib/api";

const AuthContext = createContext(null);

export function readAuthSnapshot() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SNAPSHOT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp && payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
}

function readToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
}

function buildSnapshot(profile) {
  if (!profile) {
    return null;
  }

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    name: profile.fullName,
    phone: profile.phone,
    publicMetadata: {
      role: profile.role,
    },
    primaryEmailAddress: profile.email
      ? { emailAddress: profile.email }
      : undefined,
    role: profile.role,
    persistedAt: Date.now(),
  };
}

function persistSession({ token, profile }) {
  const snapshot = buildSnapshot(profile);

  if (!snapshot || !token) {
    localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
    return null;
  }

  localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);
  localStorage.setItem(STORAGE_KEYS.AUTH_SNAPSHOT, JSON.stringify(snapshot));
  localStorage.setItem(STORAGE_KEYS.USER_ROLE, normalizeRole(profile.role));
  localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, normalizeRole(profile.role));
  return snapshot;
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
}

export function updateLocalAuthSnapshot(patch) {
  if (typeof window === "undefined") {
    return;
  }

  const current = readAuthSnapshot();
  if (!current) {
    return;
  }

  localStorage.setItem(
    STORAGE_KEYS.AUTH_SNAPSHOT,
    JSON.stringify({
      ...current,
      ...patch,
      persistedAt: Date.now(),
    }),
  );
}

export function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => {
    const initialToken = readToken();
    if (isTokenExpired(initialToken)) {
      clearSession();
      return null;
    }
    return readAuthSnapshot();
  });
  const [token, setToken] = useState(() => {
    const initialToken = readToken();
    return isTokenExpired(initialToken) ? null : initialToken;
  });
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const nextToken = readToken();
    if (isTokenExpired(nextToken)) {
      clearSession();
      setSnapshot(null);
      setToken(null);
      setIsLoaded(true);
      return;
    }
    setSnapshot(readAuthSnapshot());
    setToken(nextToken);
    setIsLoaded(true);
  }, []);

  const value = useMemo(
    () => ({
      isLoaded,
      token,
      snapshot,
      isSignedIn: Boolean(token && snapshot),
      async login(options = {}) {
        const response = options.phone
          ? await loginWithPhoneOtp({
              phone: options.phone,
              otp: options.otp,
            })
          : await loginWithPassword({
              email: options.email,
              password: options.password,
            });
        const nextSnapshot = persistSession(response.data);
        setToken(response.data.token);
        setSnapshot(nextSnapshot);
        return response;
      },
      async register(options = {}) {
        const response = options.otp && options.phone
          ? await registerWithPhoneOtp({
              fullName: options.fullName,
              phone: options.phone,
              otp: options.otp,
              role: options.role,
            })
          : await registerWithPassword({
              fullName: options.fullName,
              email: options.email,
              password: options.password,
              phone: options.phone,
              role: options.role,
            });
        const nextSnapshot = persistSession(response.data);
        setToken(response.data.token);
        setSnapshot(nextSnapshot);
        return response;
      },
      async logout() {
        await logoutSession().catch(() => {});
        clearSession();
        setToken(null);
        setSnapshot(null);
        localStorage.removeItem(STORAGE_KEYS.ROLE_LOCK);
        window.location.href = "/";
      },
    }),
    [isLoaded, snapshot, token],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("AuthProvider is required.");
  }

  return context;
}

export function useAuth() {
  const { isLoaded, isSignedIn } = useAuthContext();

  return {
    isLoaded,
    isSignedIn,
  };
}

export function useUser() {
  const { snapshot } = useAuthContext();

  return {
    user: snapshot,
  };
}

export function useClerk() {
  const { logout } = useAuthContext();

  return {
    signOut: logout,
  };
}

export function useHostedAuthActions() {
  const { login, register } = useAuthContext();

  return {
    login,
    register,
    loginWithGoogle: async () => {
      throw new Error("Google sign-in is not available in local auth mode.");
    },
  };
}

export function SignedIn({ children }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded || !isSignedIn) {
    return null;
  }

  return children;
}

export function SignedOut({ children }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded || isSignedIn) {
    return null;
  }

  return children;
}
