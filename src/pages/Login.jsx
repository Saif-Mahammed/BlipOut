import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Compass, Eye, EyeOff, Loader2, ShoppingCart, Truck } from "lucide-react";
import { useAuth, useHostedAuthActions, useUser } from "@/lib/auth";
import { sendPhoneOtp } from "@/lib/api";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { AuthShell } from "@/components/brand/AuthShell";
import { OtpInput, PhoneInput } from "@/components/auth/PhoneOtpFields";
import { toE164IndiaPhone } from "@/components/auth/phone-utils";
import { Badge } from "@/components/ui/badge";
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

export default function Login({ role: initialRole }) {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { login } = useHostedAuthActions();
  const role = normalizeRole(initialRole) || USER_ROLES.CUSTOMER;
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [authMode, setAuthMode] = useState("phone");
  const [phone, setPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState(["", "", "", "", "", ""]);
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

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
  const phoneOtpValue = phoneOtp.join("");
  const loginErrorText = String(loginError || "");
  const phoneNotRegistered =
    loginErrorText.includes("PHONE_NOT_REGISTERED") ||
    loginErrorText.toLowerCase().includes("no account");

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const timer = window.setTimeout(() => setResendTimer((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendTimer]);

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
      await login({ email, password });
    } catch (err) {
      setLoginError(getFriendlyErrorMessage(err, "Sign in failed. Please try again."));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone) {
      setLoginError("Please enter your WhatsApp phone number.");
      return;
    }

    setLoginLoading(true);
    setLoginError("");
    try {
      await sendPhoneOtp({ phone: normalizedPhone, purpose: "login" });
      setPhoneOtpSent(true);
      setPhoneOtp(["", "", "", "", "", ""]);
      setResendTimer(30);
    } catch (err) {
      setLoginError(getFriendlyErrorMessage(err, "Could not send WhatsApp OTP."));
    } finally {
      setLoginLoading(false);
    }
  };

  const handlePhoneLogin = async () => {
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone || phoneOtpValue.length !== 6) {
      setLoginError("Enter your mobile number and 6-digit OTP.");
      return;
    }

    setLoginLoading(true);
    setLoginError("");
    try {
      await login({ phone: normalizedPhone, otp: phoneOtpValue });
    } catch (err) {
      setLoginError(getFriendlyErrorMessage(err, "Phone sign in failed. Please try again."));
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
          <h3 className="mt-4 text-2xl font-semibold">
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
              alt="BlipOut logo"
              className="mx-auto h-14 w-14 rounded-2xl object-cover"
            />
            <h2 className="mt-5 text-center text-2xl font-bold text-[#1e1633]">
              Welcome back
            </h2>
            <p className="mt-1 text-center text-sm text-[#6f7291]">
              Sign in to continue
            </p>

            <nav
              aria-label="Choose sign in role"
              className="mx-auto mt-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-[#f4f2ff] p-1 text-[0.78rem] font-semibold leading-none shadow-inner shadow-[#1e1633]/5"
            >
              {loginTabs.map((item) => (
                <Link
                  key={item.role}
                  to={item.route}
                  className={`flex h-10 shrink-0 items-center justify-center rounded-full px-3.5 text-center transition-colors sm:h-11 sm:px-4 ${
                    role === item.role
                      ? "bg-white text-[#1e1633] shadow-[0_10px_24px_rgba(30,22,51,0.1)]"
                      : "text-[#6f7291] hover:text-[#1e1633]"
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
                {phoneNotRegistered && role !== USER_ROLES.LOCAL_MOBILITY_PROVIDER ? (
                  <span>
                    {" "}
                    <Link className="font-semibold underline" to="/signup">
                      Create account
                    </Link>
                  </span>
                ) : phoneNotRegistered ? (
                  <span> Delivery partner access is created by BlipOut operations.</span>
                ) : null}
              </div>
            ) : null}

            {authMode === "phone" ? (
              <form
                className="mt-5 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (phoneOtpSent) {
                    handlePhoneLogin();
                  } else {
                    handleSendPhoneOtp();
                  }
                }}
              >
                {!phoneOtpSent ? <PhoneInput value={phone} onChange={setPhone} autoFocus /> : null}
                {phoneOtpSent ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-semibold text-[#1e1633]">
                        Enter the 6-digit code sent to +91 {phone}
                      </p>
                      <p className="mt-1 text-xs text-[#6f7291]">
                        Keep this screen open while you check WhatsApp.
                      </p>
                    </div>
                    <OtpInput value={phoneOtp} onChange={setPhoneOtp} disabled={loginLoading} />
                  </div>
                ) : null}
                <button
                  type="submit"
                  disabled={loginLoading || (phoneOtpSent ? phoneOtpValue.length !== 6 : phone.length !== 10)}
                  className="mt-4 w-full rounded-2xl bg-[#25D366] py-3 font-semibold text-white transition-colors hover:bg-[#1fb857] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {loginLoading ? <Loader2 className="mr-2 inline size-4 animate-spin" /> : null}
                  {loginLoading
                    ? "Please wait..."
                    : phoneOtpSent
                      ? "Verify & Sign In"
                      : "Send OTP on WhatsApp"}
                </button>
                {!phoneOtpSent ? (
                  <p className="text-center text-xs font-medium text-[#6f7291]">
                    A 6-digit code will be sent to your WhatsApp.
                  </p>
                ) : null}
                {phoneOtpSent ? (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <button
                      type="button"
                      onClick={handleSendPhoneOtp}
                      disabled={loginLoading || resendTimer > 0}
                      className="font-semibold text-[#6c5ce7] disabled:text-[#a0a4b8]"
                    >
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend OTP"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneOtpSent(false);
                        setPhoneOtp(["", "", "", "", "", ""]);
                        setResendTimer(0);
                        setLoginError("");
                      }}
                      className="font-semibold text-[#6f7291] hover:text-[#1e1633]"
                    >
                      Change number
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("email");
                    setLoginError("");
                  }}
                  className="w-full py-2 text-sm font-semibold text-[#6f7291] transition hover:text-[#6c5ce7]"
                >
                  Sign in with email
                </button>
              </form>
            ) : (
            <form
              className="mt-5 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                handleEmailLogin();
              }}
            >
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
                  className="absolute right-2 top-[calc(50%+14px)] flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#6f7291] transition-colors hover:bg-[#f1eeff] hover:text-[#1e1633] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6c5ce7]/30"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="mt-4 w-full rounded-2xl bg-[#6c5ce7] py-3 font-semibold text-white transition-colors hover:bg-[#5b4bd6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#6c5ce7]/20 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {loginLoading ? <Loader2 className="mr-2 inline size-4 animate-spin" /> : null}
                {loginLoading ? "Signing in…" : "Sign In"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("phone");
                  setLoginError("");
                }}
                className="w-full py-2 text-sm font-semibold text-[#6f7291] transition hover:text-[#6c5ce7]"
              >
                Use WhatsApp OTP instead
              </button>
            </form>
            )}

            {role !== USER_ROLES.LOCAL_MOBILITY_PROVIDER && (
              <div className="mt-3 text-center text-sm text-[#6f7291]">
                <Link className="font-semibold text-[#6c5ce7]" to="/forgot-password">
                  Forgot password?
                </Link>
              </div>
            )}

            {role === USER_ROLES.LOCAL_MOBILITY_PROVIDER ? (
              <p className="mt-4 text-center text-sm text-[#8a8fab]">
                Credentials are issued by BlipOut.<br />
                Contact your supervisor if you need access.
              </p>
            ) : (
              <div className="mt-5 text-center text-sm text-[#6f7291]">
                Don’t have an account?{" "}
                <Link className="font-semibold text-[#6c5ce7]" to="/signup">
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
