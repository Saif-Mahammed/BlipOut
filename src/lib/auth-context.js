import { createContext, useContext } from "react";

export const AuthContext = createContext(null);

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("AuthProvider is required.");
  }

  return context;
}
