import { useAuthContext } from "@/lib/auth-context";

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
