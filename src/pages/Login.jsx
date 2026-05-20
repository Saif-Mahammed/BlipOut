import { useEffect, useMemo, useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Compass, Eye, EyeOff, Loader2, ShoppingCart, Truck } from "lucide-react";
import { useAuth, useHostedAuthActions } from "@/lib/auth-hooks";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { AuthShell } from "@/components/brand/AuthShell";
import { Badge } from "@/components/ui/badge";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  getProductHomeRoute,
  getProductLoginRoute,
  getProductSurfaceForRole,
  getProductSignupRoute,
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
  [USER_ROLES.THELA_VENDOR]: {
    eyebrow: "Vendor sign in",
    title: "Back to your mobile store.",
    description: "Go live on the map. Your customers are waiting nearby.",
    panelLabel: "Vendor access",
    panelTitle: "Your neighbourhood knows you.",
    panelBody: "Start broadcasting your location and let nearby subscribers know you are here.",
    icon: ShoppingCart,
    bullets: ["Go live on map", "Manage inventory", "Access status"],
    alternateRoute: ROUTES.LOGIN_CUSTOMER,
    alternateCta: "Customer access?",
    primaryCta: "Continue as vendor",
  },
};

const loginTabs = [
  { role: USER_ROLES.CUSTOMER, label: "Customer", shortLabel: "Customer", route: ROUTES.LOGIN_CUSTOMER },
  { role: USER_ROLES.STORE_OWNER, label: "Store", shortLabel: "Store", route: ROUTES.LOGIN_STORE },
  { role: USER_ROLES.LOCAL_MOBILITY_PROVIDER, label: "Rider", shortLabel: "Rider", route: ROUTES.LOGIN_PARTNER },
  { role: USER_ROLES.THELA_VENDOR, label: "Vendor", shortLabel: "Vendor", route: ROUTES.LOGIN_THELA },
];

function safeLocalStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
}

export default function Login({ role: initialRole }) {
  const { tx } = useAutoTranslate();

  const { isSignedIn } = useAuth();
  const { login } = useHostedAuthActions();
  const navigate = useNavigate();
  const role = normalizeRole(initialRole) || USER_ROLES.CUSTOMER;
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const productSurface = getProductSurfaceForRole(role);

  useEffect(() => {
    safeLocalStorageSet(STORAGE_KEYS.USER_ROLE, role);
  }, [role]);

  useEffect(() => {
    setIsRedirecting(false);
  }, [role]);

  const currentMeta = useMemo(() => roleMeta[role], [role]);

  const handleEmailLogin = async () => {
    if (!email.trim()) {
      setLoginError("Please enter your email address.");
      return;
    }
    if (!password) {
      setLoginError("Please enter your password.");
      return;
    }

    setLoginLoading(true);
    setLoginError("");
    try {
      const response = await login({ email, password });
      const signedInRole = normalizeRole(response?.data?.profile?.role || role);
      setIsRedirecting(true);
      navigate(getDashboardRoute(signedInRole), { replace: true });
    } catch (err) {
      setLoginError(getFriendlyErrorMessage(err, "Sign in failed. Please try again."));
      setIsRedirecting(false);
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
      compactMobile
      homeRoute={getProductHomeRoute(role)}
      brandLogo={productSurface?.logoPath}
      brandName={productSurface?.product}
    >
      {isRedirecting && isSignedIn ? (
        <div className="rounded-[1.7rem] bg-[linear-gradient(135deg,#131b2e_0%,#283044_58%,#4f46e5_100%)] px-6 py-7 text-[#faf8ff]">
          <Badge className="rounded-full bg-white/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f1ea]">
            Signed in
          </Badge>
          <h3 className="mt-4 text-2xl font-semibold">
            Taking you in.
          </h3>
          <p className="mt-3 text-sm leading-7 text-white/78">
            Routing you to the correct dashboard now.
          </p>
        </div>
      ) : (
        <div className="px-0 pb-20 sm:px-0 sm:pb-8">
          <div className="mx-auto w-full max-w-md rounded-[1.45rem] border border-[#131b2e]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.99),rgba(247,245,255,0.96))] p-4 shadow-[0_18px_46px_rgba(30,22,51,0.08)] sm:rounded-[2rem] sm:p-6">
            <div className="flex items-center gap-3">
              <img
                src={productSurface?.logoPath || "/blipout-logo-mark.jpg"}
                alt="BlipOut logo"
                className="h-12 w-12 rounded-2xl object-cover shadow-[0_10px_24px_rgba(30,22,51,0.1)]"
              />
              <div className="min-w-0">
                <h2 className="text-xl font-black leading-tight text-[#131b2e] sm:text-2xl">
                  Welcome back
                </h2>
                <p className="mt-0.5 text-sm text-[#464555]">
                  Sign in to continue
                </p>
              </div>
            </div>

            <nav
              aria-label="Choose sign in role"
              className="mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-[#f2f3ff] p-1 text-[0.72rem] font-bold leading-none shadow-inner shadow-[#131b2e]/5 sm:text-[0.78rem]"
            >
              {loginTabs.map((item) => (
                <Link
                  key={item.role}
                  to={getProductLoginRoute(item.role)}
                  className={`flex h-10 min-w-0 items-center justify-center rounded-xl px-1.5 text-center transition-colors sm:h-11 sm:rounded-full sm:px-4 ${
                    role === item.role
                      ? "bg-white text-[#131b2e] shadow-[0_10px_24px_rgba(30,22,51,0.1)]"
                      : "text-[#464555] hover:text-[#131b2e]"
                  }`}
                  aria-current={role === item.role ? "page" : undefined}
                >
                  <span className="block whitespace-nowrap sm:hidden">{item.shortLabel}</span>
                  <span className="hidden whitespace-nowrap sm:block">{item.label}</span>
                </Link>
              ))}
            </nav>

            {loginError ? (
              <div
                className="mt-4 rounded-xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm text-[#dc2626]"
                aria-live="polite"
              >
                {loginError}
              </div>
            ) : null}

            <form
              className="mt-5 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                handleEmailLogin();
              }}
            >
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#464555]">{tx("Email")}</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  spellCheck={false}
                  inputMode="email"
                  placeholder="you@blipout.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-shell w-full px-4 py-3"
                  aria-label="Email"
                />
              </label>
              <div className="relative">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-[#464555]">{tx("Password")}</span>
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-shell w-full px-4 py-3 pr-12"
                    aria-label="Password"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-[calc(50%+14px)] flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#464555] transition-colors hover:bg-[#e2e7ff] hover:text-[#131b2e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]/30"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="mt-4 w-full rounded-2xl bg-[#4f46e5] py-3 font-semibold text-white transition-colors hover:bg-[#3525cd] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#4f46e5]/20 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {loginLoading ? <Loader2 className="mr-2 inline size-4 animate-spin" /> : null}
                {loginLoading ? "Signing in…" : "Sign In"}
              </button>
              <p className="text-center text-[11px] leading-5 text-[#464555] sm:text-xs">
                WhatsApp OTP is only used once during signup phone verification.
              </p>
            </form>

            {role !== USER_ROLES.LOCAL_MOBILITY_PROVIDER && (
              <div className="mt-3 text-center text-sm text-[#464555]">
                <Link className="font-semibold text-[#4f46e5]" to="/forgot-password">
                  Forgot password?
                </Link>
              </div>
            )}

            {role === USER_ROLES.LOCAL_MOBILITY_PROVIDER ? (
              <p className="mt-4 text-center text-sm text-[#777587]">
                Credentials are issued by BlipOut.<br />
                Contact your supervisor if you need access.
              </p>
            ) : (
              <div className="mt-5 text-center text-sm text-[#464555]">
                Don’t have an account?{" "}
                <Link className="font-semibold text-[#4f46e5]" to={getProductSignupRoute(role)}>
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
