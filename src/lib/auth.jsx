/* eslint-disable react-refresh/only-export-components */
import {
  KindeProvider,
  useKindeAuth,
} from "@kinde-oss/kinde-auth-react";
import { useEffect } from "react";
import { STORAGE_KEYS, getDashboardRoute, normalizeRole } from "@/lib/app-config";
import { env, hasRequiredAuthEnv } from "@/lib/env";

function mapUser(user) {
  if (!user) {
    return null;
  }

  const firstName = user.givenName || user.given_name || user.firstName || "";
  const lastName = user.familyName || user.family_name || user.lastName || "";
  const fullName =
    `${firstName} ${lastName}`.trim() || user.name || user.email || "Guest";

  return {
    ...user,
    firstName,
    lastName,
    fullName,
    imageUrl: user.picture || user.imageUrl || "",
    primaryEmailAddress: user.email
      ? { emailAddress: user.email }
      : undefined,
    publicMetadata: user.publicMetadata || {},
  };
}

function readAuthSnapshot() {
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

function writeAuthSnapshot(user) {
  if (typeof window === "undefined") {
    return;
  }

  const mapped = mapUser(user);

  if (!mapped) {
    localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
    return;
  }

  localStorage.setItem(
    STORAGE_KEYS.AUTH_SNAPSHOT,
    JSON.stringify({
      ...mapped,
      persistedAt: Date.now(),
    })
  );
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
    })
  );
}

function AuthSnapshotSync() {
  const { user, isAuthenticated, isLoading } = useKindeAuth();

  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (isAuthenticated && user) {
      writeAuthSnapshot(user);
      return;
    }

    localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
  }, [isAuthenticated, isLoading, user]);

  return null;
}

export function AuthProvider({ children }) {
  if (!hasRequiredAuthEnv()) {
    return children;
  }

  return (
    <KindeProvider
      clientId={env.kindeClientId}
      domain={env.kindeDomain}
      redirectUri={env.kindeRedirectUri}
      logoutUri={env.kindeLogoutUri}
      callbacks={{
        onSuccess: (user) => {
          writeAuthSnapshot(user);
          const savedRole = normalizeRole(
            localStorage.getItem(STORAGE_KEYS.USER_ROLE)
          );
          const nextRoute = getDashboardRoute(savedRole);

          if (window.location.pathname !== nextRoute) {
            window.history.replaceState({}, document.title, nextRoute);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
        },
      }}
    >
      <AuthSnapshotSync />
      {children}
    </KindeProvider>
  );
}

export function useAuth() {
  const { isAuthenticated, isLoading } = useKindeAuth();
  const snapshot = readAuthSnapshot();

  return {
    isSignedIn: isAuthenticated || Boolean(snapshot),
    isLoaded: !isLoading,
  };
}

export function useUser() {
  const { user } = useKindeAuth();
  const snapshot = readAuthSnapshot();

  return {
    user: mapUser(user) || snapshot,
  };
}

export function useClerk() {
  const { logout } = useKindeAuth();

  return {
    signOut: async () => {
      localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
      await logout();
    },
  };
}

export function useHostedAuthActions() {
  const { login, register } = useKindeAuth();

  const handleLogin = async (options = undefined) => {
    if (options) {
      try {
        return await login(options);
      } catch {
        return login();
      }
    }
    return login();
  };

  const handleRegister = async (options = undefined) => {
    if (options) {
      try {
        return await register(options);
      } catch {
        return register();
      }
    }
    return register();
  };

  const loginWithGoogle = async () => {
    try {
      return await login({
        authUrlParams: {
          connection_id: "google",
        },
      });
    } catch {
      return login();
    }
  };

  return {
    login: handleLogin,
    register: handleRegister,
    loginWithGoogle,
  };
}

export function SignedIn({ children }) {
  const { isAuthenticated, isLoading } = useKindeAuth();

  if (isLoading || !isAuthenticated) {
    return null;
  }

  return children;
}

export function SignedOut({ children }) {
  const { isAuthenticated, isLoading } = useKindeAuth();

  if (isLoading || isAuthenticated) {
    return null;
  }

  return children;
}
