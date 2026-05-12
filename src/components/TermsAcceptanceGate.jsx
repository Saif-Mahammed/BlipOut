import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getTermsStatus } from "@/lib/api";
import { ROUTES, STORAGE_KEYS, USER_ROLES, normalizeRole } from "@/lib/app-config";
import { useAuth, useUser } from "@/lib/auth-hooks";

function termsRouteForRole(role) {
  if (role === USER_ROLES.STORE_OWNER) return ROUTES.TERMS_STORE;
  if (role === USER_ROLES.LOCAL_MOBILITY_PROVIDER) return ROUTES.TERMS_PARTNER;
  if (role === USER_ROLES.THELA_VENDOR) return ROUTES.TERMS_THELA;
  return ROUTES.TERMS_CUSTOMER;
}

export default function TermsAcceptanceGate({ children, role }) {
  const location = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [state, setState] = useState({ loading: true, requiresAcceptance: false, version: null });
  const normalizedRole = normalizeRole(role || user?.role || user?.publicMetadata?.role || USER_ROLES.CUSTOMER);

  useEffect(() => {
    let alive = true;
    if (!isLoaded || !isSignedIn) return undefined;

    getTermsStatus(normalizedRole)
      .then((response) => {
        if (!alive) return;
        const data = response?.data || {};
        const localAcceptedVersion = localStorage.getItem(`${STORAGE_KEYS.TNC_ACCEPTED}_${normalizedRole}_version`);
        setState({
          loading: false,
          requiresAcceptance: data.requiresAcceptance === true && localAcceptedVersion !== data.currentVersion,
          version: data.currentVersion || null,
        });
      })
      .catch(() => {
        if (alive) setState({ loading: false, requiresAcceptance: false, version: null });
      });

    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, normalizedRole]);

  if (state.loading) return children;

  if (state.requiresAcceptance && !location.pathname.startsWith("/terms/")) {
    const termsPath = termsRouteForRole(normalizedRole);
    if (location.pathname !== termsPath) {
      return <Navigate to={termsPath} replace state={{ requiredVersion: state.version }} />;
    }
  }

  return children;
}
