import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, ShoppingBag, ShoppingCart, Store } from "lucide-react";
import { useAuth, useHostedAuthActions } from "@/lib/auth";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { AuthShell } from "@/components/brand/AuthShell";
import { Badge } from "@/components/ui/badge";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

export default function Signup() {
  const { isSignedIn } = useAuth();
  const { register } = useHostedAuthActions();
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [selectedRole, setSelectedRole] = useState(USER_ROLES.CUSTOMER);
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  useEffect(() => {
    if (!isSignedIn) {
      return;
    }

    const userRole = normalizeRole(
      localStorage.getItem(STORAGE_KEYS.USER_ROLE) || USER_ROLES.CUSTOMER
    );

    setShowSuccess(true);

    const timer = window.setTimeout(() => {
      const termsRoute = {
        [USER_ROLES.CUSTOMER]: ROUTES.TERMS_CUSTOMER,
        [USER_ROLES.STORE_OWNER]: ROUTES.TERMS_STORE,
        [USER_ROLES.THELA_VENDOR]: ROUTES.TERMS_THELA,
      }[userRole] || getDashboardRoute(userRole);
      navigate(termsRoute);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isSignedIn, navigate]);

  const handleSignup = async () => {
    if (!acceptedLegal) {
      setSignupError("Please accept the Terms and Privacy Policy to create your account.");
      return;
    }
    if (!fullName.trim()) {
      setSignupError("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setSignupError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setSignupError("Password must be at least 8 characters.");
      return;
    }

    setSignupLoading(true);
    setSignupError("");
    try {
      localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, selectedRole);
      localStorage.setItem(STORAGE_KEYS.USER_ROLE, selectedRole);
      await register({
        fullName,
        email,
        password,
        role: selectedRole,
      });
    } catch (err) {
      setSignupError(getFriendlyErrorMessage(err, "Sign up failed. Please try again."));
    } finally {
      setSignupLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Create account"
      title="Pick your side and get in."
      description="Choose the account you need and continue. That’s it."
      panelLabel="BlipOut access"
      panelTitle="Choose the account that matches how you use BlipOut."
      panelBody="Your account role decides where BlipOut takes you after sign up."
      supportCards={[]}
    >
      <AnimatePresence mode="wait">
        {showSuccess ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="rounded-[1.7rem] bg-[linear-gradient(135deg,#1e1633_0%,#2a2147_58%,#6c5ce7_100%)] px-6 py-7 text-[#f5f6fa]"
          >
            <Badge className="rounded-full bg-white/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f1ea]">
              Welcome
            </Badge>
            <h3 className="mt-4 text-2xl font-semibold">
              Account created.
            </h3>
            <p className="mt-3 text-sm leading-7 text-white/78">
              Sending you into BlipOut now.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="choices"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="grid gap-4"
          >
            <div className="mx-auto w-full max-w-sm rounded-[2rem] border border-[#1e1633]/8 bg-white p-6 shadow-[0_24px_60px_rgba(30,22,51,0.08)]">
              <img
                src="/blipout-logo-mark.jpg"
                alt="BlipOut"
                className="mx-auto h-14 w-14 rounded-2xl object-cover"
              />
              <h2 className="mt-5 text-center text-2xl font-bold text-[#1e1633]">
                Create account
              </h2>
              <p className="mt-1 text-center text-sm text-[#6f7291]">
                Choose your account type and get started
              </p>

              {signupError ? (
                <div className="mt-4 rounded-xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm text-[#dc2626]">
                  {signupError}
                </div>
              ) : null}

              <form
                className="mt-5 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSignup();
                }}
              >
                <input
                  type="text"
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-2xl border border-[#1e1633]/10 px-4 py-3 focus:border-[#6c5ce7] focus:outline-none"
                />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-[#1e1633]/10 px-4 py-3 focus:border-[#6c5ce7] focus:outline-none"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-[#1e1633]/10 px-4 py-3 pr-12 focus:border-[#6c5ce7] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#6f7291] transition-colors hover:bg-[#f1eeff] hover:text-[#1e1633] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6c5ce7]/30"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { id: USER_ROLES.CUSTOMER, label: "Customer", shortLabel: "Customer", Icon: ShoppingBag },
                    { id: USER_ROLES.STORE_OWNER, label: "Store", shortLabel: "Store", Icon: Store },
                    { id: USER_ROLES.THELA_VENDOR, label: "Vendor", shortLabel: "Vendor", Icon: ShoppingCart },
                  ].map(({ id, label, shortLabel, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedRole(id);
                        localStorage.setItem(STORAGE_KEYS.USER_ROLE, id);
                        localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, id);
                      }}
                      className={`min-h-20 rounded-2xl px-2 py-3 text-xs font-semibold leading-tight transition-colors sm:px-3 ${
                        selectedRole === id
                          ? "bg-[#6c5ce7] text-white"
                          : "bg-[#f1eeff] text-[#6c5ce7]"
                      }`}
                      aria-label={label}
                    >
                      <Icon size={16} className="mx-auto mb-1" />
                      <span className="block whitespace-nowrap">{shortLabel}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={signupLoading || !acceptedLegal}
                  className="mt-4 w-full rounded-2xl bg-[#6c5ce7] py-3 font-semibold text-white transition-colors hover:bg-[#5b4bd6] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {signupLoading ? "Creating account..." : "Create account"}
                </button>

                <label className="mt-4 flex min-h-11 items-start gap-3 rounded-2xl border border-[#1e1633]/8 bg-[#fbfbff] px-4 py-3 text-left text-xs leading-5 text-[#6f7291]">
                  <input
                    type="checkbox"
                    checked={acceptedLegal}
                    onChange={(event) => setAcceptedLegal(event.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-[#c9c5df] text-[#6c5ce7] focus:ring-[#6c5ce7]"
                  />
                  <span>
                    I have read and accept the{" "}
                    <Link
                      className="font-semibold text-[#6c5ce7]"
                      to={
                        selectedRole === USER_ROLES.STORE_OWNER
                          ? ROUTES.TERMS_STORE
                          : selectedRole === USER_ROLES.THELA_VENDOR
                            ? ROUTES.TERMS_THELA
                            : ROUTES.TERMS_CUSTOMER
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Terms
                    </Link>{" "}
                    and{" "}
                    <Link
                      className="font-semibold text-[#6c5ce7]"
                      to={ROUTES.PRIVACY}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>
              </form>

              <div className="mt-5 text-center text-sm text-[#6f7291]">
                Already have an account?{" "}
                <Link className="font-semibold text-[#6c5ce7]" to="/login">
                  Sign in
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
