import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Eye, EyeOff, FileText, Gift, ShieldCheck, ShoppingBag, ShoppingCart, Store } from "lucide-react";
import { useAuth, useHostedAuthActions } from "@/lib/auth-hooks";
import { acceptTnc, sendPhoneOtp } from "@/lib/api";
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

const LAUNCH_OFFER = {
  starts: "15/05/2026",
  ends: "15/06/2026",
  storePrice: "₹499/month",
  vendorPrice: "₹99/month",
};

const SIGNUP_TERMS_BY_ROLE = {
  [USER_ROLES.CUSTOMER]: [
    "This is the Customer account flow. Customer accounts can browse stores, place orders, use wallet features, create reviews, raise disputes, and receive delivery or support updates.",
    "Customers are responsible for accurate delivery details, lawful orders, real reviews, honest disputes, and authorized payments. Refund or cancellation eligibility depends on order status, proof, seller actions, delivery status, and platform review.",
    "BlipOut is not the seller of listed goods. Product quality, pricing, stock, taxes, packaging, and fulfilment remain the responsibility of the approved seller.",
    "Misuse, fake disputes, payment abuse, harassment, scraping, or attempts to bypass platform controls may restrict ordering, wallet, promotions, checkout, and support access.",
    "By accepting as a Customer, you agree to customer-specific checkout, wallet, delivery, refund, dispute, notification, and platform safety rules.",
  ],
  [USER_ROLES.STORE_OWNER]: [
    "This is the Store Owner account flow for fixed-location kirana stores and larger local stores. Store accounts are subject to onboarding, admin approval, required photos, serviceability, and visibility controls.",
    "Store owners are responsible for product accuracy, stock, pricing, GST/tax settings, licences, safe products, packaging, fulfilment, order acceptance, and truthful communication.",
    "Vendor self-delivery is not allowed unless BlipOut explicitly enables it. BlipOut-managed delivery, proof, payout, commission, settlement, and refund rules apply.",
    "Stores may be hidden, rejected, suspended, blocklisted, or removed for fake photos, unsafe goods, repeated disputes, non-fulfilment, abuse, fraud, legal risk, or policy breach.",
    "By accepting as a Store Owner, you agree to store-specific photo verification, commission, payout, order management, visibility, dispute, and compliance rules.",
  ],
  [USER_ROLES.THELA_VENDOR]: [
    "This is the Small Vendor account flow for thela, push-cart, mobile, and small local vendors. This is separate from the fixed store dashboard and store-owner terms.",
    "Small vendors may need subscription access, admin approval, verification photos, payout setup, and active platform controls before going live or being shown to nearby customers.",
    "The Go Live feature may broadcast your GPS location to nearby customers. You can stop broadcasting at any time. Stop requests are customer requests, not a legal obligation to wait, sell, or deliver.",
    "You are responsible for vending, food-safety, municipal, tax, product accuracy, and lawful selling compliance. False listings, unsafe products, fake photos, or harassment may lead to restriction.",
    "By accepting as a Small Vendor, you agree to small-vendor-specific broadcast, stop-request, subscription, verification, payout, and compliance rules.",
  ],
};

function legalStorageKey(baseKey, role) {
  return `${baseKey}_${normalizeRole(role)}`;
}

function readLegalAcceptance(baseKey, role) {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(legalStorageKey(baseKey, role)) === "true";
}

export default function Signup() {
  const { isSignedIn } = useAuth();
  const { register } = useHostedAuthActions();
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState(["", "", "", "", "", ""]);
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [selectedRole, setSelectedRole] = useState(USER_ROLES.CUSTOMER);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [legalModal, setLegalModal] = useState(null);
  const [legalScrolledToBottom, setLegalScrolledToBottom] = useState(false);
  const acceptedLegal = acceptedTerms && acceptedPrivacy;
  const phoneOtpValue = phoneOtp.join("");

  const legalCopy = useMemo(() => ({
    terms: {
      title: "Terms & Conditions",
      Icon: FileText,
      storageKey: legalStorageKey(STORAGE_KEYS.TNC_ACCEPTED, selectedRole),
      body: SIGNUP_TERMS_BY_ROLE[selectedRole] || SIGNUP_TERMS_BY_ROLE[USER_ROLES.CUSTOMER],
    },
    privacy: {
      title: "Privacy Policy",
      Icon: ShieldCheck,
      storageKey: legalStorageKey(STORAGE_KEYS.PRIVACY_ACCEPTED, selectedRole),
      body: [
        "BlipOut collects account details, phone/email, role, addresses, approximate location, order records, wallet activity, support messages, proof images, and device/browser metadata needed to run the service.",
        `Your selected account type is ${selectedRole === USER_ROLES.STORE_OWNER ? "Store Owner" : selectedRole === USER_ROLES.THELA_VENDOR ? "Small Vendor" : "Customer"}. Data use, dashboard access, notifications, and operational records are limited to that role's workflow.`,
        "Location is used to show nearby stores, route deliveries, support vendor broadcasts, and improve service availability. You can deny location access and search manually where supported.",
        "Payment details are handled through payment providers such as Razorpay. BlipOut stores references required for reconciliation, receipts, refunds, support, and fraud prevention, not sensitive card or UPI credentials.",
        "WhatsApp and push notifications may be used for OTP, order updates, wallet updates, invoices, support, and operational messages.",
        "We retain records needed for legal, tax, fraud-prevention, dispute, support, and platform operations. Deletion requests may preserve records required by law or unresolved operational matters.",
        "By accepting, you consent to this processing for operating BlipOut and keeping the local commerce workflow reliable.",
      ],
    },
  }), [selectedRole]);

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

  useEffect(() => {
    setAcceptedTerms(readLegalAcceptance(STORAGE_KEYS.TNC_ACCEPTED, selectedRole));
    setAcceptedPrivacy(readLegalAcceptance(STORAGE_KEYS.PRIVACY_ACCEPTED, selectedRole));
    setLegalModal(null);
    setLegalScrolledToBottom(false);
  }, [selectedRole]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const timer = window.setTimeout(() => setResendTimer((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendTimer]);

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
    if (!isStrongPassword(password)) {
      setSignupError("Password must be at least 8 characters and include one uppercase letter and one number.");
      return;
    }
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone || phoneOtpValue.length !== 6) {
      setSignupError("Verify your WhatsApp number with the 6-digit OTP before creating the account.");
      return;
    }

    setSignupLoading(true);
    setSignupError("");
    try {
      localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, selectedRole);
      localStorage.setItem(STORAGE_KEYS.USER_ROLE, selectedRole);
      const response = await register({
        fullName,
        email,
        password,
        phone: normalizedPhone,
        otp: phoneOtpValue,
        role: selectedRole,
      });
      const profileId = response?.data?.profile?.id;
      if (profileId) {
        await Promise.all([
          acceptTnc({ userId: profileId, role: selectedRole, version: "terms-2026-05-03" }),
          acceptTnc({ userId: profileId, role: selectedRole, version: "privacy-2026-05-03" }),
        ]);
      }
    } catch (err) {
      setSignupError(getFriendlyErrorMessage(err, "Sign up failed. Please try again."));
    } finally {
      setSignupLoading(false);
    }
  };

  const handleSendSignupOtp = async () => {
    const normalizedPhone = toE164IndiaPhone(phone);
    if (!normalizedPhone) {
      setSignupError("Please enter your WhatsApp phone number.");
      return;
    }

    setSignupLoading(true);
    setSignupError("");
    try {
      await sendPhoneOtp({ phone: normalizedPhone, purpose: "signup" });
      setPhoneOtpSent(true);
      setPhoneOtp(["", "", "", "", "", ""]);
      setResendTimer(30);
    } catch (err) {
      setSignupError(getFriendlyErrorMessage(err, "Could not send WhatsApp OTP."));
    } finally {
      setSignupLoading(false);
    }
  };

  const openLegalModal = (type) => {
    setLegalModal(type);
    setLegalScrolledToBottom(false);
  };

  const acceptLegalModal = () => {
    if (!legalModal || !legalScrolledToBottom) {
      return;
    }
    if (legalModal === "terms") {
      setAcceptedTerms(true);
    } else {
      setAcceptedPrivacy(true);
    }
    localStorage.setItem(legalCopy[legalModal].storageKey, "true");
    setLegalModal(null);
  };

  const activeLegal = legalModal ? legalCopy[legalModal] : null;

  return (
    <AuthShell
      eyebrow="Create account"
      title="Pick your side and get in."
      description="Choose the account you need and continue. That’s it."
      panelLabel="BlipOut access"
      panelTitle="Choose the account that matches how you use BlipOut."
      panelBody="Your account role decides where BlipOut takes you after sign up."
      supportCards={[
        {
          variant: "launch",
          kicker: "Launch offer live",
          title: "First working month free",
          body: `Stores and small vendors activate free from ${LAUNCH_OFFER.starts} to ${LAUNCH_OFFER.ends}. Customers stay free.`,
          footer: `${LAUNCH_OFFER.storePrice} store / ${LAUNCH_OFFER.vendorPrice} vendor after the free month`,
        },
        {
          title: "Phone verified once",
          body: "WhatsApp OTP protects the first account setup. After that, sign in with email and password.",
        },
      ]}
    >
      <AnimatePresence mode="wait">
        {showSuccess ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="rounded-[1.7rem] bg-[linear-gradient(135deg,#131b2e_0%,#283044_58%,#4f46e5_100%)] px-6 py-7 text-[#faf8ff]"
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
            <div className="mx-auto w-full max-w-sm rounded-[2rem] border border-[#131b2e]/8 bg-white p-6 shadow-[0_24px_60px_rgba(30,22,51,0.08)]">
              <div className="mb-5 rounded-[1.5rem] border border-[#4f46e5]/20 bg-[linear-gradient(135deg,#4f46e5_0%,#8b5cf6_56%,#131b2e_100%)] p-4 text-white shadow-[0_18px_42px_rgba(108,92,231,0.28)]">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/16">
                    <Gift size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.65rem] font-black uppercase tracking-[0.16em] text-white/78">
                      Launch offer live
                    </p>
                    <p className="mt-1 text-lg font-black leading-6">
                      First working month free
                    </p>
                    <p className="mt-1 text-xs font-semibold leading-5 text-white/78">
                      Stores and small vendors activate free until {LAUNCH_OFFER.ends}. Customers stay free.
                    </p>
                  </div>
                </div>
              </div>
              <img
                src="/blipout-logo-mark.jpg"
                alt="BlipOut logo"
                className="mx-auto h-14 w-14 rounded-2xl object-cover"
              />
              <h2 className="mt-5 text-center text-2xl font-bold text-[#131b2e]">
                Create account
              </h2>
              <p className="mt-1 text-center text-sm text-[#464555]">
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
                  className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
                />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 pr-12 focus:border-[#4f46e5] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#464555] transition-colors hover:bg-[#e2e7ff] hover:text-[#131b2e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]/30"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <PasswordStrength password={password} />

                {!phoneOtpSent ? <PhoneInput value={phone} onChange={setPhone} autoFocus={false} /> : null}
                {phoneOtpSent ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-semibold text-[#131b2e]">
                        Enter the 6-digit code sent to +91 {phone}
                      </p>
                      <p className="mt-1 text-xs text-[#464555]">
                        OTP verifies your phone once. Future sign-ins use your email and password.
                      </p>
                    </div>
                    <OtpInput value={phoneOtp} onChange={setPhoneOtp} disabled={signupLoading} />
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={handleSendSignupOtp}
                  disabled={signupLoading || phone.length !== 10 || (phoneOtpSent && resendTimer > 0)}
                  className="w-full rounded-2xl border border-[#131b2e]/10 bg-white py-3 text-sm font-semibold text-[#131b2e] disabled:opacity-55"
                >
                  {phoneOtpSent
                    ? resendTimer > 0
                      ? `Resend in ${resendTimer}s`
                      : "Resend OTP"
                    : "Verify phone on WhatsApp"}
                </button>
                {phoneOtpSent ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneOtpSent(false);
                      setPhoneOtp(["", "", "", "", "", ""]);
                      setResendTimer(0);
                      setSignupError("");
                    }}
                    className="w-full py-2 text-sm font-semibold text-[#464555] hover:text-[#131b2e]"
                  >
                    Change number
                  </button>
                ) : (
                  <p className="text-center text-xs font-medium text-[#464555]">
                    A 6-digit code will be sent to WhatsApp for first-time verification only.
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { id: USER_ROLES.CUSTOMER, label: "Customer", shortLabel: "Customer", Icon: ShoppingBag },
                    { id: USER_ROLES.STORE_OWNER, label: "Store", shortLabel: "Store", Icon: Store },
                    { id: USER_ROLES.THELA_VENDOR, label: "Small vendor", shortLabel: "Vendor", Icon: ShoppingCart },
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
                          ? "bg-[#4f46e5] text-white"
                          : "bg-[#e2e7ff] text-[#4f46e5]"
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
                  disabled={
                    signupLoading ||
                    !acceptedLegal ||
                    !phoneOtpSent ||
                    phoneOtpValue.length !== 6
                  }
                  className="mt-4 w-full rounded-2xl bg-[#4f46e5] py-3 font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {signupLoading ? "Creating account..." : "Create account"}
                </button>

                <div className="mt-4 grid gap-2 rounded-2xl border border-[#131b2e]/8 bg-[#ffffff] p-3 text-xs leading-5 text-[#464555]">
                  {[
                    ["terms", acceptedTerms, "Terms & Conditions"],
                    ["privacy", acceptedPrivacy, "Privacy Policy"],
                  ].map(([type, accepted, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => openLegalModal(type)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-left transition-colors hover:bg-[#f2f3ff]"
                    >
                      <span className="font-semibold text-[#131b2e]">{label}</span>
                      {accepted ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#16a34a]">
                          <CheckCircle2 size={15} /> Accepted
                        </span>
                      ) : (
                        <span className="font-semibold text-[#4f46e5]">Open and accept</span>
                      )}
                    </button>
                  ))}
                </div>
              </form>

              <div className="mt-5 text-center text-sm text-[#464555]">
                Already have an account?{" "}
                <Link className="font-semibold text-[#4f46e5]" to="/login">
                  Sign in
                </Link>
              </div>
              <p className="mt-3 text-center text-xs font-semibold leading-5 text-[#777587]">
                Delivery partners do not self-register. Use the rider login after BlipOut operations gives you credentials.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {activeLegal ? (
          <motion.div
            className="fixed inset-0 z-[100] grid place-items-center bg-[#131b2e]/45 px-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="flex max-h-[86vh] w-full max-w-xl flex-col rounded-[28px] bg-white shadow-[0_28px_70px_rgba(30,22,51,0.22)]"
              initial={{ y: 18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 18, opacity: 0 }}
            >
              <div className="flex items-center gap-3 border-b border-[#131b2e]/8 p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                  <activeLegal.Icon size={20} />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#131b2e]">{activeLegal.title}</h3>
                  <p className="text-xs text-[#464555]">Scroll to the bottom to accept.</p>
                </div>
              </div>
              <div
                className="max-h-[52vh] overflow-y-auto p-5 text-sm leading-7 text-[#4f536f]"
                onScroll={(event) => {
                  const target = event.currentTarget;
                  setLegalScrolledToBottom(
                    target.scrollTop + target.clientHeight >= target.scrollHeight - 20,
                  );
                }}
              >
                {activeLegal.body.map((paragraph) => (
                  <p key={paragraph} className="mb-4">{paragraph}</p>
                ))}
                <p className="font-semibold text-[#131b2e]">
                  End of {activeLegal.title}. Please accept only if you understand and agree.
                </p>
              </div>
              <div className="flex flex-col gap-2 border-t border-[#131b2e]/8 p-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setLegalModal(null)}
                  className="min-h-11 rounded-2xl border border-[#131b2e]/10 px-5 text-sm font-semibold text-[#131b2e]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={acceptLegalModal}
                  disabled={!legalScrolledToBottom}
                  className="min-h-11 rounded-2xl bg-[#4f46e5] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  I Accept
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </AuthShell>
  );
}

function isStrongPassword(password) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

function PasswordStrength({ password }) {
  const hasUpper = /[A-Z]/.test(password);
  const hasNum = /[0-9]/.test(password);
  const long = password.length >= 8;
  const score = !password ? 0 : long && hasUpper && hasNum ? 3 : long ? 2 : 1;
  const label = ["", "Weak", "Fair", "Strong"][score];
  const color = ["", "bg-red-500", "bg-amber-400", "bg-green-500"][score];
  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[1, 2, 3].map((i) => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i <= score ? color : "bg-gray-200"}`} />
        ))}
      </div>
      <p className="mt-1 text-xs text-[#464555]">{label}</p>
    </div>
  );
}
