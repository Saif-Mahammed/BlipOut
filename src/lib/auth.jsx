import React, { useEffect, useMemo, useState } from "react";
import { STORAGE_KEYS, normalizeRole } from "@/lib/app-config";
import {
  loginWithPassword,
  logoutSession,
  registerWithPassword,
} from "@/lib/api";
import { AuthContext } from "@/lib/auth-context";
import { useAuth } from "@/lib/auth-hooks";
import { readAuthSnapshot } from "@/lib/auth-storage";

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

  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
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

  if (!snapshot) {
    safeStorageRemove(STORAGE_KEYS.AUTH_TOKEN);
    safeStorageRemove(STORAGE_KEYS.AUTH_SNAPSHOT);
    return null;
  }

  if (token) {
    safeStorageSet(STORAGE_KEYS.AUTH_TOKEN, token);
  }
  safeStorageSet(STORAGE_KEYS.AUTH_SNAPSHOT, JSON.stringify(snapshot));
  safeStorageSet(STORAGE_KEYS.USER_ROLE, normalizeRole(profile.role));
  safeStorageSet(STORAGE_KEYS.ROLE_LOCK, normalizeRole(profile.role));
  return snapshot;
}

function clearSession() {
  safeStorageRemove(STORAGE_KEYS.AUTH_TOKEN);
  safeStorageRemove(STORAGE_KEYS.AUTH_SNAPSHOT);
  safeStorageRemove(STORAGE_KEYS.USER_ROLE);
  safeStorageRemove(STORAGE_KEYS.ROLE_LOCK);
}

export function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => {
    const initialToken = readToken();
    if (initialToken && isTokenExpired(initialToken)) {
      safeStorageRemove(STORAGE_KEYS.AUTH_TOKEN);
    }
    return readAuthSnapshot();
  });
  const [token, setToken] = useState(() => {
    const initialToken = readToken();
    return initialToken && !isTokenExpired(initialToken) ? initialToken : null;
  });
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const nextToken = readToken();
    if (nextToken && isTokenExpired(nextToken)) {
      safeStorageRemove(STORAGE_KEYS.AUTH_TOKEN);
      setToken(null);
    }
    setSnapshot(readAuthSnapshot());
    setIsLoaded(true);
  }, []);

  const value = useMemo(
    () => ({
      isLoaded,
      token,
      snapshot,
      isSignedIn: Boolean(snapshot),
      async login(options = {}) {
        const response = await loginWithPassword({
          email: options.email,
          password: options.password,
          turnstileToken: options.turnstileToken,
        });
        const nextSnapshot = persistSession(response.data);
        setToken(response.data?.token || null);
        setSnapshot(nextSnapshot);
        return response;
      },
      async register(options = {}) {
        const response = await registerWithPassword({
          fullName: options.fullName,
          email: options.email,
          password: options.password,
          phone: options.phone,
          otp: options.otp,
          role: options.role,
          turnstileToken: options.turnstileToken,
        });
        const nextSnapshot = persistSession(response.data);
        setToken(response.data?.token || null);
        setSnapshot(nextSnapshot);
        return response;
      },
      async logout() {
        await logoutSession().catch(() => {});
        clearSession();
        setToken(null);
        setSnapshot(null);
        window.location.href = "/";
      },
    }),
    [isLoaded, snapshot, token],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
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
