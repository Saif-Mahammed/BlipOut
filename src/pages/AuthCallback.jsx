import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-hooks";
import {
  getDashboardRoute,
  ROUTES,
  STORAGE_KEYS,
  normalizeRole,
} from "@/lib/app-config";

const AuthCallback = () => {
  const navigate = useNavigate();
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    let cancelled = false;

    const handleCallback = async () => {
    if (!isLoaded) {
      return;
    }

    const hasSnapshot = Boolean(localStorage.getItem(STORAGE_KEYS.AUTH_SNAPSHOT));

    if (!isSignedIn && !hasSnapshot) {
      navigate(ROUTES.HOME, { replace: true });
      return;
    }

    const savedRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));
    if (!cancelled) {
      navigate(getDashboardRoute(savedRole), { replace: true });
    }
    };

    handleCallback();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8ff] px-6">
      <div className="rounded-[2rem] border border-[#131b2e]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,246,250,0.9))] px-8 py-10 text-center shadow-[0_24px_60px_rgba(30,22,51,0.1)]">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#4f46e5]">
          BlipOut
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-[#131b2e]">
          Finishing secure sign-in
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#464555]">
          We&apos;re syncing your session and sending you to the right dashboard.
        </p>
      </div>
    </div>
  );
};

export default AuthCallback;
