import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, errorMessage, TOKEN_KEY } from "@/lib/api";
import { pickUser } from "@/lib/normalize";

export const ROLE_HOME = { customer: "/shop", store_owner: "/store", thela_vendor: "/thela", local_mobility_provider: "/delivery", admin: "/admin" };
export const navLinksFor = (role) => role === "store_owner"
  ? [["/store", "Store Console"]]
  : role === "thela_vendor"
    ? [["/thela", "Thela"]]
  : role === "local_mobility_provider"
    ? [["/delivery", "Deliveries"]]
  : [
    ["/shop", "Shop"],
    ["/community", "Community"],
    ["/orders", "Orders"],
  ];
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!token);
  const [sessionError, setSessionError] = useState(null);
  const [tick, setTick] = useState(0);

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setSessionError(null);
  }, []);

  useEffect(() => {
    if (!token) { setUser(null); setSessionError(null); setLoading(false); return; }
    setLoading(true);
    setSessionError(null);
    api.session()
      .then((d) => setUser(pickUser(d)))
      .catch((e) => { if (e.response?.status === 401) signOut(); else setSessionError(errorMessage(e)); })
      .finally(() => setLoading(false));
  }, [token, signOut, tick]);

  const signIn = (t, u) => {
    localStorage.setItem(TOKEN_KEY, t);
    setUser(u);
    setSessionError(null);
    setToken(t);
  };

  const updateUser = (nextUser) => setUser((current) => {
    const merged = current ? { ...current, ...nextUser } : nextUser;
    if (!merged) return merged;
    const resolvedName = nextUser?.name ?? nextUser?.fullName ?? nextUser?.full_name ?? merged.name;
    return { ...merged, name: resolvedName, fullName: resolvedName, full_name: resolvedName };
  });

  const role = user?.role || (token ? null : "customer");
  return (
    <Ctx.Provider value={{ token, user, loading, role, signIn, signOut, updateUser, isAuthed: !!token, sessionError, retrySession: () => setTick((t) => t + 1) }}>
      {children}
    </Ctx.Provider>
  );
}
