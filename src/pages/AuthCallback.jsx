import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import {
  getDashboardRoute,
  ROUTES,
  STORAGE_KEYS,
  normalizeRole,
} from "@/lib/app-config";

void apiRequest;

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
    const pendingRole = localStorage.getItem("blipout_pending_role");
    if (pendingRole && pendingRole !== "undefined") {
      try {
        const headers = {
          "Content-Type": "application/json",
        };
        if (import.meta.env.VITE_ENABLE_DEV_AUTH_BYPASS === "true") {
          headers["x-dev-user-id"] = "local-customer";
          headers["x-dev-role"] = pendingRole;
          headers["x-dev-email"] = "customer@blipout.dev";
          headers["x-dev-name"] = "Local Customer";
        }
        await fetch(`${import.meta.env.VITE_API_URL}/api/v1/profile/role`, {
          method: "POST",
          headers,
          body: JSON.stringify({ role: pendingRole }),
        });
      } catch {
        // Non-fatal — role assignment can be retried
      }
      localStorage.removeItem("blipout_pending_role");
    }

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
    <div className="flex min-h-screen items-center justify-center bg-[#f5f6fa] px-6">
      <div className="rounded-[2rem] border border-[#1e1633]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(245,246,250,0.9))] px-8 py-10 text-center shadow-[0_24px_60px_rgba(30,22,51,0.1)]">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#6c5ce7]">
          BlipOut
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-[#1e1633]">
          Finishing secure sign-in
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#6f7291]">
          We&apos;re syncing your session and sending you to the right dashboard.
        </p>
      </div>
    </div>
  );
};

export default AuthCallback;
