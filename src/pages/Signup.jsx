import { useEffect, useMemo, useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Eye, EyeOff, FileText, Gift, ShieldCheck, ShoppingBag, ShoppingCart, Store, Truck } from "lucide-react";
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
  getProductHomeRoute,
  getProductSurfaceForRole,
  getProductLoginRoute,
  normalizeRole,
} from "@/lib/app-config";

const signupPhoneOtpRequired = import.meta.env.VITE_SIGNUP_PHONE_OTP_REQUIRED === "true";

const LAUNCH_OFFER = {
  starts: "15/05/2026",
  ends: "15/06/2026",
  storePrice: "₹499/month",
  vendorPrice: "₹99/month",
};

const SIGNUP_TERMS_BY_ROLE = {
  [USER_ROLES.CUSTOMER]: [
    "Customer accounts let you browse stores, place orders, use wallet features, write reviews, raise disputes, and receive delivery and support updates. Future sign-ins use your email and password — phone OTP is a one-time step.",
    "You are responsible for accurate delivery details, lawful orders, genuine reviews, honest disputes, and authorized payments. Refund and cancellation eligibility depends on order status, evidence, and platform review.",
    "BlipOut is a platform, not the seller. Product quality, pricing, stock, packaging, and fulfilment are the responsibility of each listed seller.",
    "Misuse, fake disputes, payment abuse, or attempts to bypass platform controls may restrict your access to checkout, wallet, and support features.",
  ],
  [USER_ROLES.STORE_OWNER]: [
    "Store accounts are for fixed-location kirana and local stores. Activation requires onboarding, admin approval, verified photos, and ongoing compliance with serviceability and visibility rules.",
    "You are responsible for product accuracy, stock levels, pricing, GST settings, safe packaging, timely fulfilment, and honest communication with customers.",
    "Delivery is BlipOut-managed unless explicitly agreed otherwise. Commission, payout settlement timelines, and refund rules apply to all orders fulfilled through the platform.",
    "Stores may be hidden or removed for fake content, unsafe goods, repeated disputes, non-fulfilment, or serious policy violations.",
  ],
  [USER_ROLES.THELA_VENDOR]: [
    "Small vendor accounts are for thela, push-cart, and mobile vendors. Activation may require subscription access, admin approval, and verification before you appear to nearby customers.",
    "Go Live broadcasts your GPS location to customers nearby. You can stop at any time and are not obligated to wait, sell, or deliver once a stop request is placed.",
    "You are responsible for local vending compliance, food safety where applicable, product accuracy, and lawful conduct. False listings, unsafe goods, or harassment may lead to account restriction.",
    "Subscription fees, payout timing, and platform visibility rules apply. Final charges are always shown before activation or renewal.",
  ],
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: [
    "Delivery partner accounts are created by BlipOut operations after approval, training, and credential assignment.",
    "Partner access is for pickup, delivery, proof upload, and route completion workflows only.",
    "You are responsible for safe handovers, accurate proof uploads, lawful conduct, and protecting customer/store order details.",
    "Access may be paused or removed for unsafe conduct, repeated failed handovers, fake proofs, or policy violations.",
  ],
};

const SIGNUP_META_BY_ROLE = {
  [USER_ROLES.CUSTOMER]: {
    eyebrow: "Customer signup",
    title: "Create your customer account.",
    description: "A focused entry for nearby shopping, wallet checkout, order tracking, and support.",
    panelLabel: "Customer access",
    panelTitle: "Start with the customer app.",
    panelBody: "Your account opens the customer dashboard after signup.",
  },
  [USER_ROLES.STORE_OWNER]: {
    eyebrow: "Store owner signup",
    title: "Create your store owner account.",
    description: "A separate setup path for store onboarding, inventory, order handling, and payouts.",
    panelLabel: "Store access",
    panelTitle: "Set up your store account.",
    panelBody: "Your account opens the store onboarding and owner dashboard.",
  },
  [USER_ROLES.THELA_VENDOR]: {
    eyebrow: "Small vendor signup",
    title: "Create your small vendor account.",
    description: "A lightweight setup path for mobile vendors, live location, simple inventory, and access status.",
    panelLabel: "Vendor access",
    panelTitle: "Set up your vendor account.",
    panelBody: "Your account opens the small vendor dashboard after activation.",
  },
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: {
    eyebrow: "Delivery partner access",
    title: "Request delivery partner credentials.",
    description: "Delivery accounts stay operations-issued so pickup, handover, and proof workflows remain controlled.",
    panelLabel: "Partner access",
    panelTitle: "Delivery partner signup is approval-based.",
    panelBody: "Use this screen to understand access. Once operations creates your account, sign in from the partner login.",
  },
};

function legalStorageKey(baseKey, role) {
  return `${baseKey}_${normalizeRole(role)}`;
}

function readLegalAcceptance(baseKey, role) {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(legalStorageKey(baseKey, role)) === "true";
}

export default function Signup({ initialRole }) {
  const { tx } = useAutoTranslate();

  const { isSignedIn } = useAuth();
  const { register } = useHostedAuthActions();
  const navigate = useNavigate();
  const lockedRole = initialRole ? normalizeRole(initialRole) : null;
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
  const [selectedRole, setSelectedRole] = useState(lockedRole || USER_ROLES.CUSTOMER);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [legalModal, setLegalModal] = useState(null);
  const [legalScrolledToBottom, setLegalScrolledToBottom] = useState(false);
  const acceptedLegal = acceptedTerms && acceptedPrivacy;
  const phoneOtpValue = phoneOtp.join("");
  const roleLocked = Boolean(lockedRole);
  const signupMeta = SIGNUP_META_BY_ROLE[selectedRole] || SIGNUP_META_BY_ROLE[USER_ROLES.CUSTOMER];
  const isDeliveryPartnerSignup = selectedRole === USER_ROLES.LOCAL_MOBILITY_PROVIDER;
  const productSurface = getProductSurfaceForRole(selectedRole);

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
        "BlipOut collects account details, phone, email, role, addresses, location, order records, wallet activity, support messages, proof images, and device metadata to operate the service.",
        "Location is used to show nearby stores, route deliveries, and support vendor broadcasts. You can deny location access and search manually.",
        "Payments are processed by Razorpay. BlipOut stores only references needed for reconciliation, receipts, and fraud prevention — not card or UPI credentials.",
        "WhatsApp and push notifications may be used for OTP, order updates, wallet changes, and support messages.",
        "Records are kept as required for legal, tax, dispute, and platform operations. By accepting, you consent to this processing to run the BlipOut service.",
      ],
    },
  }), [selectedRole]);

  useEffect(() => {
    if (lockedRole) {
      setSelectedRole(lockedRole);
      localStorage.setItem(STORAGE_KEYS.USER_ROLE, lockedRole);
      localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, lockedRole);
    }
  }, [lockedRole]);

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
    if (isDeliveryPartnerSignup) {
      setSignupError("Delivery partner accounts are created by BlipOut operations. Use partner login after you receive credentials.");
      return;
    }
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
    if (!normalizedPhone) {
      setSignupError("Please enter your WhatsApp phone number.");
      return;
    }
    if (signupPhoneOtpRequired && phoneOtpValue.length !== 6) {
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
        otp: signupPhoneOtpRequired ? phoneOtpValue : undefined,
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
      eyebrow={signupMeta.eyebrow}
      title={signupMeta.title}
      description={signupMeta.description}
      panelLabel={signupMeta.panelLabel}
      panelTitle={signupMeta.panelTitle}
      panelBody={signupMeta.panelBody}
      homeRoute={getProductHomeRoute(selectedRole)}
      brandLogo={productSurface?.logoPath}
      brandName={productSurface?.product}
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
          body: signupPhoneOtpRequired
            ? "WhatsApp OTP protects the first account setup. After that, sign in with email and password."
            : "For this Guntakal test launch, phone OTP is temporarily off. Sign in with email and password after signup.",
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
                src={productSurface?.logoPath || "/blipout-logo-mark.jpg"}
                alt="BlipOut logo"
                className="mx-auto h-14 w-14 rounded-2xl object-cover"
              />
              <h2 className="mt-5 text-center text-2xl font-bold text-[#131b2e]">
                {isDeliveryPartnerSignup ? "Partner access" : "Create account"}
              </h2>
              <p className="mt-1 text-center text-sm text-[#464555]">
                {roleLocked ? "This screen is dedicated to your selected app" : "Choose your account type and get started"}
              </p>

              {signupError ? (
                <div className="mt-4 rounded-xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm text-[#dc2626]">
                  {signupError}
                </div>
              ) : null}

              {isDeliveryPartnerSignup ? (
                <div className="mt-5 grid gap-3">
                  <div className="rounded-2xl border border-[#7c3aed]/15 bg-[#f5f3ff] p-4 text-left">
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white text-[#7c3aed]">
                        <Truck size={20} />
                      </span>
                      <div>
                        <h3 className="text-base font-black text-[#131b2e]">{tx("Operations-issued credentials")}</h3>
                        <p className="mt-2 text-sm font-semibold leading-6 text-[#464555]">
                          Delivery partners are approved and created by BlipOut operations. This keeps pickup queues, customer details, and proof workflows protected.
                        </p>
                      </div>
                    </div>
                  </div>
                  <Link
                    to={getProductLoginRoute(USER_ROLES.LOCAL_MOBILITY_PROVIDER)}
                    className="flex min-h-12 items-center justify-center rounded-2xl bg-[#7c3aed] px-5 text-sm font-black text-white"
                  >
                    Go to partner login
                  </Link>
                  <a
                    href="mailto:contact@blipout.com"
                    className="flex min-h-12 items-center justify-center rounded-2xl border border-[#131b2e]/10 bg-white px-5 text-sm font-black text-[#131b2e]"
                  >
                    Contact operations
                  </a>
                </div>
              ) : (
              <>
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
                  className="w-full rounded-2xl border border-[#131b2e]/10 bg-[#f8f8fc] px-4 py-3.5 text-[#131b2e] placeholder:text-[#9896ad] focus:border-[#4f46e5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/10 transition-all"
                />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-[#131b2e]/10 bg-[#f8f8fc] px-4 py-3.5 text-[#131b2e] placeholder:text-[#9896ad] focus:border-[#4f46e5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/10 transition-all"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-[#131b2e]/10 bg-[#f8f8fc] px-4 py-3.5 pr-12 text-[#131b2e] placeholder:text-[#9896ad] focus:border-[#4f46e5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/10 transition-all"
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

                {!phoneOtpSent || !signupPhoneOtpRequired ? <PhoneInput value={phone} onChange={setPhone} autoFocus={false} /> : null}
                {phoneOtpSent && signupPhoneOtpRequired ? (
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
                {signupPhoneOtpRequired ? (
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
                ) : null}
                {phoneOtpSent && signupPhoneOtpRequired ? (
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
                ) : signupPhoneOtpRequired ? (
                  <p className="text-center text-xs font-medium text-[#464555]">
                    A 6-digit code will be sent to WhatsApp for first-time verification only.
                  </p>
                ) : (
                  <p className="rounded-2xl border border-[#4f46e5]/15 bg-[#f2f3ff] px-4 py-3 text-center text-xs font-bold leading-5 text-[#4f46e5]">
                    Phone OTP is temporarily disabled for this Guntakal test launch.
                  </p>
                )}

                <div className="mt-5">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-[#9896ad]">{tx("Account type")}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: USER_ROLES.CUSTOMER, label: "Customer", desc: "Browse & shop", Icon: ShoppingBag },
                      { id: USER_ROLES.STORE_OWNER, label: "Store", desc: "Sell & manage", Icon: Store },
                      { id: USER_ROLES.THELA_VENDOR, label: "Vendor", desc: "Go live & sell", Icon: ShoppingCart },
                    ].map(({ id, label, desc, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        disabled={roleLocked}
                        onClick={() => {
                          if (roleLocked) return;
                          setSelectedRole(id);
                          localStorage.setItem(STORAGE_KEYS.USER_ROLE, id);
                          localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, id);
                        }}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl px-2 py-4 text-center transition-all ${
                          selectedRole === id
                            ? "bg-[#4f46e5] text-white shadow-[0_8px_24px_rgba(79,70,229,0.28)]"
                          : "border border-[#131b2e]/8 bg-[#f2f3ff] text-[#4f46e5] hover:bg-[#e2e7ff]"
                        } ${roleLocked ? "cursor-default" : ""}`}
                        aria-label={label}
                      >
                        <span className={`flex size-9 items-center justify-center rounded-xl ${selectedRole === id ? "bg-white/15" : "bg-[#4f46e5]/10"}`}>
                          <Icon size={17} />
                        </span>
                        <span className="block text-xs font-bold leading-none">{label}</span>
                        <span className={`block text-[10px] font-medium leading-none ${selectedRole === id ? "text-white/70" : "text-[#9896ad]"}`}>{desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-1.5 rounded-2xl border border-[#131b2e]/8 bg-[#f8f8fc] p-2">
                  {[
                    ["terms", acceptedTerms, "Terms & Conditions"],
                    ["privacy", acceptedPrivacy, "Privacy Policy"],
                  ].map(([type, accepted, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => openLegalModal(type)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-left shadow-sm transition-colors hover:bg-[#f0f0fc]"
                    >
                      <span className="text-sm font-semibold text-[#131b2e]">{label}</span>
                      {accepted ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#16a34a]">
                          <CheckCircle2 size={14} /> Accepted
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs font-bold text-[#4f46e5]">{tx("Read &amp; accept")}</span>
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={
                    signupLoading ||
                    !acceptedLegal ||
                    (signupPhoneOtpRequired && (!phoneOtpSent || phoneOtpValue.length !== 6))
                  }
                  className="mt-2 w-full rounded-2xl bg-[#4f46e5] py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(79,70,229,0.22)] transition-all hover:bg-[#3525cd] hover:shadow-[0_12px_28px_rgba(79,70,229,0.32)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  {signupLoading ? "Creating account…" : "Create account"}
                </button>
              </form>

              <div className="mt-5 text-center text-sm text-[#464555]">
                Already have an account?{" "}
                <Link className="font-semibold text-[#4f46e5]" to={getProductLoginRoute(selectedRole)}>
                  Sign in
                </Link>
              </div>
              </>
              )}
              {!isDeliveryPartnerSignup ? (
                <p className="mt-3 text-center text-xs font-semibold leading-5 text-[#777587]">
                  Delivery partners use the separate partner access screen after BlipOut operations gives credentials.
                </p>
              ) : null}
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
                  <p className="text-xs text-[#464555]">{tx("Scroll to the bottom to accept.")}</p>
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
