import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Building2, CircleCheckBig, Compass, Eye, EyeOff, Truck } from "lucide-react";
import { useAuth, useHostedAuthActions, useUser } from "@/lib/auth";
import { AuthShell } from "@/components/brand/AuthShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

const roleMeta = {
  [USER_ROLES.CUSTOMER]: {
    eyebrow: "Customer sign in",
    title: "Back to your nearby stores.",
    description: "One sign in, then straight into your customer dashboard.",
    panelLabel: "Customer access",
    panelTitle: "Sign in and continue where you left off.",
    panelBody: "Orders, saved stores, and delivery updates are waiting on the other side.",
    icon: Compass,
    bullets: ["Nearby stores", "Saved favorites", "Order tracking"],
    alternateRoute: ROUTES.LOGIN_STORE,
    alternateCta: "Need store owner access?",
    primaryCta: "Continue as customer",
  },
  [USER_ROLES.STORE_OWNER]: {
    eyebrow: "Store owner sign in",
    title: "Back to your store operations.",
    description: "Open the store dashboard without another setup screen.",
    panelLabel: "Store access",
    panelTitle: "Sign in and get back to work.",
    panelBody: "Products, visibility, and local orders stay behind one clean route.",
    icon: Building2,
    bullets: ["Products", "Visibility", "Orders"],
    alternateRoute: ROUTES.LOGIN_CUSTOMER,
    alternateCta: "Need customer access?",
    primaryCta: "Continue as store owner",
  },
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: {
    eyebrow: "Delivery partner sign in",
    title: "Back to your delivery route.",
    description: "Claim ready deliveries, manage active drop-offs, and close handovers cleanly.",
    panelLabel: "Delivery access",
    panelTitle: "Sign in and open your partner dashboard.",
    panelBody: "Ready pickups, live deliveries, and completion updates stay in one lightweight screen.",
    icon: Truck,
    bullets: ["Ready pickups", "Active drop-offs", "Delivery completion"],
    alternateRoute: ROUTES.LOGIN_CUSTOMER,
    alternateCta: "Need customer access?",
    primaryCta: "Continue as delivery partner",
  },
};

function formatRoleLabel(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return "store owner";
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return "delivery partner";
    case USER_ROLES.CUSTOMER:
    default:
      return "customer";
  }
}

export default function Login({ role: initialRole }) {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { login, loginWithGoogle } = useHostedAuthActions();
  const role = normalizeRole(initialRole) || USER_ROLES.CUSTOMER;
  const lockedRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.ROLE_LOCK));
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [roleLockNotice, setRoleLockNotice] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
  }, [role]);

  useEffect(() => {
    if (!isSignedIn || !user) {
      return;
    }

    const userRole = normalizeRole(
      user?.publicMetadata?.role ||
        localStorage.getItem(STORAGE_KEYS.USER_ROLE) ||
        USER_ROLES.CUSTOMER
    );

    localStorage.setItem(STORAGE_KEYS.USER_ROLE, userRole);
    setIsRedirecting(true);

    const timer = window.setTimeout(() => {
      navigate(getDashboardRoute(userRole));
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isSignedIn, navigate, user]);

  const currentMeta = useMemo(() => roleMeta[role], [role]);
  const CurrentIcon = currentMeta.icon;

  const handleContinue = () => {
    const effectiveRole =
      lockedRole && lockedRole !== role ? lockedRole : role;
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, effectiveRole);
    setIsRedirecting(true);
    login();
  };

  const handlePrepareLocalRole = () => {
    localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, role);
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
    setRoleLockNotice(
      `This browser is now prepared for the ${formatRoleLabel(role)} flow.`
    );
  };

  const handleEmailLogin = async () => {
    setLoginLoading(true);
    setLoginError("");
    try {
      await login({ email, password });
    } catch (err) {
      setLoginError(err.message || "Sign in failed. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow={currentMeta.eyebrow}
      title={currentMeta.title}
      description={currentMeta.description}
      panelLabel={currentMeta.panelLabel}
      panelTitle={currentMeta.panelTitle}
      panelBody={currentMeta.panelBody}
      supportCards={[]}
    >
      {isRedirecting && isSignedIn ? (
        <div className="rounded-[1.7rem] bg-[linear-gradient(135deg,#1e1633_0%,#2a2147_58%,#6c5ce7_100%)] px-6 py-7 text-[#f5f6fa]">
          <Badge className="rounded-full bg-white/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f1ea]">
            Signed in
          </Badge>
          <h3 className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
            Taking you in.
          </h3>
          <p className="mt-3 text-sm leading-7 text-white/78">
            Routing you to the correct dashboard now.
          </p>
        </div>
      ) : (
        <div className="min-h-[70vh] px-1 py-3 sm:px-0 sm:py-6">
          <div className="mx-auto w-full max-w-md rounded-[2rem] border border-[#1e1633]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(247,245,255,0.95))] p-5 shadow-[0_24px_60px_rgba(30,22,51,0.08)] sm:p-6">
            <img
              src="/blipout-logo-mark.jpg"
              alt="BlipOut"
              className="mx-auto h-14 w-14 rounded-2xl object-cover"
            />
            <h2 className="mt-5 text-center text-2xl font-bold text-[#1e1633]">
              Welcome back
            </h2>
            <p className="mt-1 text-center text-sm text-[#6f7291]">
              Sign in to continue
            </p>

            {loginError ? (
              <div
                className="mt-4 rounded-xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm text-[#dc2626]"
                aria-live="polite"
              >
                {loginError}
              </div>
            ) : null}

            <div className="mt-5 space-y-3">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#4f5270]">Email</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  spellCheck={false}
                  inputMode="email"
                  placeholder="you@blipout.com…"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-shell w-full px-4 py-3"
                  aria-label="Email"
                />
              </label>
              <div className="relative">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-[#4f5270]">Password</span>
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password…"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-shell w-full px-4 py-3 pr-12"
                    aria-label="Password"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-4 top-[calc(50%+14px)] -translate-y-1/2 rounded-full p-1 text-[#6f7291] transition-colors hover:bg-[#f1eeff] hover:text-[#1e1633] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6c5ce7]/30"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleEmailLogin}
              className="mt-4 w-full rounded-2xl bg-[#6c5ce7] py-3 font-semibold text-white transition-colors hover:bg-[#5b4bd6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/20"
            >
              {loginLoading ? "Signing in…" : "Sign In"}
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#1e1633]/10" />
              <span className="text-xs uppercase tracking-[0.18em] text-[#6f7291]">or</span>
              <div className="h-px flex-1 bg-[#1e1633]/10" />
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  await loginWithGoogle();
                } catch (err) {
                  setLoginError(err.message || "Google sign in failed. Please try again.");
                }
              }}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[#1e1633]/10 bg-white/88 px-4 py-3 text-sm font-semibold text-[#1e1633] transition-colors hover:bg-[#f8f7ff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/14"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f1eeff] text-[#6c5ce7]">
                G
              </span>
              Continue with Google
            </button>

            <div className="mt-5 text-center text-sm text-[#6f7291]">
              Don’t have an account?{" "}
              <Link className="font-semibold text-[#6c5ce7]" to="/signup">
                Sign up
              </Link>
            </div>

            <div className="mt-5 rounded-[1.6rem] border border-[#1e1633]/8 bg-white/72 px-5 py-4 text-sm text-[#6f7291]">
              {lockedRole && lockedRole !== role ? (
                <div className="space-y-3">
                  <span className="block font-medium text-[#6c5ce7]">
                    This local account is locked to the {formatRoleLabel(lockedRole)} flow.
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handlePrepareLocalRole}
                  >
                    Switch this browser to {formatRoleLabel(role)}
                  </Button>
                  {roleLockNotice ? (
                    <p className="text-xs text-[#6f7291]">{roleLockNotice}</p>
                  ) : null}
                </div>
              ) : (
                <Link className="font-semibold text-[#1e1633]" to={currentMeta.alternateRoute}>
                  {currentMeta.alternateCta}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
