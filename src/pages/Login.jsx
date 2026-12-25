import { useEffect, useRef, useState } from "react";
import { Navigate, Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck, ShoppingBag, Store, Radio, LocateFixed, Check } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useAuth, ROLE_HOME } from "@/context/AuthContext";
import { api, errorMessage, loadScript, TOKEN_KEY } from "@/lib/api";
import { pickToken, pickUser } from "@/lib/normalize";
import { Btn } from "@/components/Primitives";
import ResponsiveSheet from "@/components/ResponsiveSheet";
import { LEGAL_ACCEPTANCE_KEY, LEGAL_ACCEPTANCE_VERSION } from "@/components/LegalConsentGate";

const WIDGET_ID = import.meta.env.VITE_MSG91_WIDGET_ID || "";
const TOKEN_AUTH = import.meta.env.VITE_MSG91_TOKEN_AUTH || "";
const OTP_LEN = Number(import.meta.env.VITE_MSG91_OTP_LENGTH || 4);
const RESEND_SECS = 30;
const PROFILE_KEY = "blipout_profile";

const Header = ({ title, text, onBack }) => (
  <div>
    {onBack && (
      <button type="button" data-testid="auth-back-btn" onClick={onBack} className="-ml-2 mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#4E5659] hover:bg-[#FDF3DC] hover:text-[#E59500]" aria-label="Back">
        <ArrowLeft className="h-4 w-4" />
      </button>
    )}
    <h1 className="text-2xl font-semibold tracking-tight text-[#22252A]">{title}</h1>
    <p className="mt-1.5 text-sm text-[#6D7578]">{text}</p>
  </div>
);

const PhoneStep = ({ phone, setPhone, busy, initializing, widgetError, onRetryWidget, onSend, signup, setMode, onSwitchToEmail }) => (
  <>
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#D6DDDB] p-1">
      {[["signin", "Sign in"], ["signup", "Sign up"]].map(([k, l]) => (
        <button type="button" key={k} data-testid={`auth-tab-${k}`} onClick={() => setMode(k)}
          className={`h-10 rounded-lg text-sm font-semibold transition-colors ${(k === "signup") === signup ? "bg-[#F7F8F7] text-[#22252A] shadow-card" : "text-[#4E5659] hover:text-[#22252A]"}`}>{l}</button>
      ))}
    </div>
    <div className="mt-5"><Header title={signup ? "Create your BlipOut account" : "Welcome back"} text={signup ? "Customers, shops, and street carts all start with a mobile number." : "Enter your mobile number. We'll text you a one-time code."} /></div>
    {widgetError && (
      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-[#FDF3DC] px-3.5 py-2.5 text-xs text-[#573700]">
        <span>{widgetError}</span>
        <button type="button" onClick={onRetryWidget} className="shrink-0 font-semibold underline underline-offset-2 hover:text-amber-950">Retry</button>
      </div>
    )}
    <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="mt-5 space-y-3.5">
      <label className="flex h-13 items-center gap-3 rounded-2xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 shadow-card focus-within:border-[#22252A] transition-colors">
        <span className="flex items-center gap-2 border-r border-[#CFD6D4] pr-3 text-sm font-semibold text-[#22252A]">
          <span aria-hidden className="flex h-4 w-6 flex-col overflow-hidden rounded-[3px] ring-1 ring-[#CFD6D4]">
            <span className="flex-1 bg-[#FF9933]" /><span className="flex flex-1 items-center justify-center bg-[#F7F8F7]"><span className="h-1.5 w-1.5 rounded-full border border-[#000080]" /></span><span className="flex-1 bg-[#138808]" />
          </span>+91
        </span>
        <input data-testid="auth-phone-input" autoFocus inputMode="numeric" autoComplete="tel-national" value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="98765 43210"
          className="w-full bg-transparent text-base font-medium tracking-wide text-[#22252A] outline-none placeholder:text-[#B7AA98]" />
      </label>
      <Btn data-testid="auth-send-otp-btn" type="submit" disabled={phone.length !== 10 || busy || initializing || Boolean(widgetError)} className="h-12 w-full">
        {busy ? "Sending code…" : initializing ? "Connecting…" : "Send OTP"}
      </Btn>
      <p className="text-center text-xs leading-5 text-[#4E5659]">
        By continuing, you agree to BlipOut&apos;s{" "}
        <Link to="/terms" className="font-medium text-[#22252A] underline underline-offset-2">Terms</Link>
        {" "}and{" "}
        <Link to="/privacy" className="font-medium text-[#22252A] underline underline-offset-2">Privacy Policy</Link>.
      </p>
      {!signup && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[#6D7578]">
            <span className="h-px flex-1 bg-[#CFD6D4]" />
            <span>or</span>
            <span className="h-px flex-1 bg-[#CFD6D4]" />
          </div>
          <Btn
            type="button"
            variant="secondary"
            data-testid="auth-switch-email"
            onClick={onSwitchToEmail}
            className="h-12 w-full"
          >
            Sign in with Email &amp; Password
          </Btn>
        </div>
      )}
    </form>
  </>
);

const EmailLoginStep = ({ email, setEmail, password, setPassword, busy, onSubmit, onBack }) => (
  <>
    <Header
      onBack={onBack}
      title="Email & Password Sign In"
      text="Sign in to any BlipOut account (Store, Street Cart, Delivery, Admin, or Customer) using your email and password."
    />
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="mt-5 space-y-3.5">
      <label htmlFor="auth-email" className="block text-sm font-medium text-[#353B3E]">Email address</label>
      <input
        id="auth-email"
        type="email"
        autoComplete="username"
        required
        autoFocus
        data-testid="auth-email-input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        className="h-12 w-full rounded-2xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 text-base font-medium text-[#22252A] shadow-card outline-none focus:border-indigo-500"
      />
      <label htmlFor="auth-password" className="block text-sm font-medium text-[#353B3E]">Password</label>
      <input
        id="auth-password"
        type="password"
        autoComplete="current-password"
        required
        minLength={6}
        maxLength={128}
        aria-describedby="auth-password-help"
        data-testid="auth-password-input"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        className="h-12 w-full rounded-2xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 text-base font-medium text-[#22252A] shadow-card outline-none focus:border-indigo-500"
      />
      <p id="auth-password-help" className="text-sm text-[#6D7578]">Passwords are case-sensitive. Enter it exactly as provided.</p>
      <Btn data-testid="auth-email-submit" type="submit" disabled={busy} className="h-12 w-full">
        {busy ? "Signing in…" : "Sign in"}
      </Btn>
      <div className="pt-1 text-center">
        <button type="button" onClick={onBack} className="text-xs font-semibold text-[#4E5659] underline underline-offset-4 hover:text-[#22252A]">
          Use phone OTP instead
        </button>
      </div>
    </form>
  </>
);

const OtpStep = ({ phone, otp, setOtp, busy, left, onVerify, onResend, onBack }) => (
  <>
    <Header onBack={onBack} title="Enter verification code" text={<>Sent to <b className="font-semibold text-[#22252A]">+91 {phone.slice(0, 5)} {phone.slice(5)}</b></>} />
    <div className="mt-6">
      <InputOTP data-testid="auth-otp-input" autoFocus maxLength={OTP_LEN} value={otp} onChange={setOtp} onComplete={onVerify} containerClassName="justify-between gap-2">
        <InputOTPGroup className="w-full justify-between gap-2">
          {Array.from({ length: OTP_LEN }).map((_, i) => (
            <InputOTPSlot key={i} index={i} className="h-14 w-full max-w-[64px] rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] text-lg font-semibold text-[#22252A] shadow-card first:rounded-xl first:border-l last:rounded-xl" />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
    <Btn data-testid="auth-verify-btn" disabled={otp.length !== OTP_LEN || busy} onClick={onVerify} className="mt-5 h-12 w-full">{busy ? "Verifying…" : "Verify & continue"}</Btn>
    <div className="mt-4 text-center text-sm">
      {left > 0
        ? <span data-testid="auth-resend-timer" className="text-[#6D7578]">Resend code in <b className="tabular-nums text-[#22252A]">0:{String(left).padStart(2, "0")}</b></span>
        : <button data-testid="auth-resend-btn" onClick={onResend} disabled={busy} className="font-semibold text-[#22252A] underline-offset-4 hover:underline">Resend OTP</button>}
    </div>
  </>
);

const ROLE_OPTS = [
  ["customer", "Customer", "Discover nearby stores and street carts, get directions, and order for Delivery or Get it myself.", ShoppingBag],
  ["shop", "Shop / Store", "Fixed neighborhood shop with a catalog, Get it myself, and optional Delivery.", Store],
  ["thela", "Street Cart", "Mobile cart or stall — share your live location so nearby buyers can find you.", Radio],
];

const RoleStep = ({ value, onChange, onNext }) => (
  <>
    <Header title="How will you use BlipOut?" text="Pick one. You can always shop as a customer too." />
    <div className="mt-6 space-y-2.5">
      {ROLE_OPTS.map(([k, l, d, Icon]) => (
        <button key={k} data-testid={`signup-role-${k}`} onClick={() => onChange(k)}
          className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left active:scale-[0.99] transition-[border-color,background-color,transform] ${value === k ? "border-slate-900 bg-[#22252A] text-[#F7F8F7] shadow-card-hover" : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] shadow-card hover:border-[#BCC5C2]"}`}>
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${value === k ? "bg-indigo-400 text-[#22252A]" : "bg-[#DDE3E1]"}`}><Icon className="h-5 w-5" /></span>
          <span>
            <span className="block font-semibold">{l}</span>
            <span className={`mt-0.5 block text-xs leading-5 ${value === k ? "text-slate-300" : "text-[#6D7578]"}`}>{d}</span>
          </span>
        </button>
      ))}
    </div>
    <Btn data-testid="signup-role-next" disabled={!value} onClick={onNext} className="mt-5 h-12 w-full">Continue</Btn>
  </>
);

const inputCls = "h-12 w-full rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-4 text-sm text-[#22252A] shadow-card outline-none focus:border-slate-900";

const DetailsStep = ({ role, busy, user, onBack, onDone }) => {
  const [name, setName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [storeEmail, setStoreEmail] = useState(user?.email || "");
  const [legalName, setLegalName] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [gstRegistered, setGstRegistered] = useState(false);
  const [gstin, setGstin] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [businessType, setBusinessType] = useState("proprietorship");
  const [routeTermsAccepted, setRouteTermsAccepted] = useState(false);
  const [addressLine1, setAddressLine1] = useState("");
  const [locality, setLocality] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [spot, setSpot] = useState(null);
  const [locating, setLocating] = useState(false);
  const [ifscInfo, setIfscInfo] = useState(null);
  const [ifscLoading, setIfscLoading] = useState(false);
  const shop = role === "shop";
  const thela = role === "thela";
  const seller = shop || thela;

  useEffect(() => {
    if (!shop || bankIfsc.length !== 11) {
      setIfscInfo(null);
      return;
    }
    let active = true;
    setIfscLoading(true);
    fetch(`https://ifsc.razorpay.com/${bankIfsc}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (!active) return;
        setIfscInfo(info && info.BANK ? info : null);
        if (info?.CITY && !city) setCity(info.CITY);
        if (info?.STATE && !state) setState(info.STATE);
      })
      .catch(() => { if (active) setIfscInfo(null); })
      .finally(() => { if (active) setIfscLoading(false); });
    return () => { active = false; };
  }, [shop, bankIfsc, city, state]);

  const pin = () => {
    if (!navigator.geolocation) return toast.error("Location isn't available on this device");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setSpot({ lat: coords.latitude, lng: coords.longitude }); setLocating(false); },
      () => { setLocating(false); toast.error("Please allow location access"); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };
  const ok = name.trim() && (
    thela
      ? (storeName.trim() && (spot || locality.trim()))
      : !shop || (storeName.trim() && legalName.trim() && storeEmail.trim() && addressLine1.trim().length >= 4 && locality.trim() && city.trim() && state.trim() && pincode.trim().length >= 4 && panNumber.trim() && (!gstRegistered || gstin.trim()) && bankAccountName.trim() && bankAccountNumber.trim() && bankIfsc.trim() && spot && routeTermsAccepted)
  );
  return (
    <>
      <Header onBack={onBack} title={thela ? "Set up your street cart" : shop ? "Set up your shop" : "Complete your profile"} text={thela ? "Go live on the neighborhood map and accept ₹5 item reservations with OTP." : shop ? "Apply to serve buyers within 10 km. Your listing appears after verification." : "One last step so stores know who they're serving."} />
      <div className="mt-6 space-y-3">
        <input data-testid="profile-name-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" className={inputCls} />
        {seller && <input data-testid="store-name-input" value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder={thela ? "Street cart name, e.g. Raju's Chaat" : "Shop name"} className={inputCls} />}
        {thela && (
          <input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Area / Street (e.g. Main Market, Guntakal)" className={inputCls} />
        )}
        {shop && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#CFD6D4]/80 bg-[#E8ECEB]/60 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6D7578]">Store &amp; Address</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input data-testid="store-email-input" type="email" value={storeEmail} onChange={(e) => setStoreEmail(e.target.value)} placeholder="Store email" className={inputCls} />
                <input value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Legal business name" className={inputCls} />
              </div>
              <input data-testid="store-address-input" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="Street address" className={inputCls} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Locality" className={inputCls} />
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className={inputCls} />
                <input value={state} onChange={(e) => setState(e.target.value)} placeholder="State" className={inputCls} />
                <input value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="PIN code" className={inputCls} />
              </div>
            </div>

            <div className="rounded-2xl border border-[#CFD6D4]/80 bg-[#E8ECEB]/60 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6D7578]">Tax &amp; Bank Settlement</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder="PAN" autoComplete="off" className={inputCls} />
                <select value={businessType} onChange={(e) => setBusinessType(e.target.value)} className={inputCls} aria-label="Business type">
                  <option value="individual">Individual</option><option value="proprietorship">Proprietorship</option><option value="partnership">Partnership</option><option value="llp">LLP</option><option value="private_limited">Private limited</option><option value="public_limited">Public limited</option>
                </select>
              </div>
              <label className="flex items-center gap-2 px-1 text-sm text-[#353B3E]"><input type="checkbox" checked={gstRegistered} onChange={(e) => setGstRegistered(e.target.checked)} className="h-4 w-4 rounded border-[#BCC5C2]" />GST registered</label>
              {gstRegistered && <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} placeholder="GSTIN" autoComplete="off" className={inputCls} />}
              <div className="grid gap-3 sm:grid-cols-2">
                <input value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} placeholder="Bank account holder name" autoComplete="name" className={inputCls} />
                <input value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value.replace(/\s/g, "").slice(0, 35))} placeholder="Bank account number" inputMode="numeric" autoComplete="off" className={inputCls} />
              </div>
              <div>
                <input value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))} placeholder="IFSC code (auto-fills bank details)" autoComplete="off" className={inputCls} />
                {ifscLoading && <p className="mt-1 px-1 text-xs text-[#6D7578]">Looking up IFSC…</p>}
                {ifscInfo && <p className="mt-1 rounded-lg bg-[#E8ECEB] px-2.5 py-1.5 text-xs font-medium text-emerald-800">{ifscInfo.BANK} · {ifscInfo.BRANCH}{ifscInfo.CITY ? `, ${ifscInfo.CITY}` : ""}</p>}
              </div>
              <label className="flex items-start gap-2 px-1 text-xs leading-5 text-[#6D7578]"><input type="checkbox" checked={routeTermsAccepted} onChange={(e) => setRouteTermsAccepted(e.target.checked)} className="mt-1 h-4 w-4 rounded border-[#BCC5C2]" />I authorize BlipOut to submit these details to Razorpay for seller settlement onboarding and accept Razorpay’s linked-account terms.</label>
            </div>
          </div>
        )}
        {seller && (
          <button data-testid="signup-pin-location" onClick={pin} disabled={locating}
            className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${spot ? "border-emerald-600/30 bg-[#E8ECEB]" : "border-dashed border-[#BCC5C2] bg-[#F7F8F7] hover:border-slate-900"}`}>
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${spot ? "bg-[#2E7D4F] text-[#F7F8F7]" : "bg-[#22252A] text-[#F7F8F7]"}`}>{spot ? <Check className="h-5 w-5" /> : <LocateFixed className={`h-5 w-5 ${locating ? "animate-spin" : ""}`} />}</span>
            <span>
              <span className="block text-sm font-semibold text-[#22252A]">{spot ? "Location pinned" : locating ? "Finding you…" : thela ? "Pin your live cart location" : "Pin my shop location"}</span>
            <span className="block text-xs text-[#6D7578]">{spot ? `${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)}` : thela ? "Optional if you entered your area above" : "Required for seller verification within the 10 km service area"}</span>
            </span>
          </button>
        )}
        <Btn data-testid="profile-submit-btn" disabled={!ok || busy} onClick={() => onDone({ name: name.trim(), storeName: storeName.trim(), storeEmail: storeEmail.trim(), legalName: legalName.trim(), panNumber, gstRegistered, gstin, bankAccountName: bankAccountName.trim(), bankAccountNumber, bankIfsc, businessType, routeTermsAccepted, addressLine1: addressLine1.trim(), locality: locality.trim(), city: city.trim(), state: state.trim(), pincode: pincode.trim(), spot })} className="h-12 w-full">
          {busy ? "Setting up…" : thela ? "Create Thela account" : shop ? "Submit for verification" : "Start exploring"}
        </Btn>
      </div>
    </>
  );
};

const ROLE_PREFIX_DENY = {
  customer: ["/store", "/thela", "/delivery", "/admin", "/blipout-admin"],
  store_owner: ["/thela", "/delivery", "/admin", "/blipout-admin"],
  thela_vendor: ["/store", "/delivery", "/admin", "/blipout-admin"],
  local_mobility_provider: ["/store", "/thela", "/admin", "/blipout-admin"],
  admin: [],
};

const safeNextForRole = (rawNext, role) => {
  if (!rawNext || typeof rawNext !== "string") return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.startsWith("/login")) return null;
  const pathname = rawNext.split("?")[0].split("#")[0];
  const denied = ROLE_PREFIX_DENY[role] || ROLE_PREFIX_DENY.customer;
  if (denied.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;
  return rawNext;
};

export default function Login() {
  const { isAuthed, role: authRole, signIn } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState(() => params.get("method") === "password" || params.get("as") === "delivery" ? "email" : "phone"); // phone | email | otp | role | details
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [ready, setReady] = useState(false);
  const [widgetError, setWidgetError] = useState(null);
  const [widgetAttempt, setWidgetAttempt] = useState(0);
  const reqId = useRef(null);
  const pending = useRef(null);
  const signup = params.get("mode") === "signup";
  const [role, setRole] = useState(["shop", "thela", "customer"].includes(params.get("as")) ? params.get("as") : null);
  const setMode = (m) => setParams((p) => { const n = new URLSearchParams(p); if (m === "signup") n.set("mode", "signup"); else n.delete("mode"); return n; }, { replace: true });

  useEffect(() => {
    if (step !== "phone") return undefined;
    let active = true;
    setWidgetError(null);
    const initializeWidget = async () => {
      try {
        let widgetId = WIDGET_ID;
        let tokenAuth = TOKEN_AUTH;
        if (!widgetId || !tokenAuth) {
          const config = await api.msg91WidgetConfig();
          widgetId ||= config?.widgetId || "";
          tokenAuth ||= config?.tokenAuth || "";
        }
        if (!widgetId || !tokenAuth) {
          throw new Error("Secure sign-in is not configured. Please contact support.");
        }
        await loadScript("https://verify.msg91.com/otp-provider.js");
        if (typeof window.initSendOTP !== "function") {
          throw new Error("Couldn't load secure sign-in. Please refresh.");
        }
        window.initSendOTP({ widgetId, tokenAuth, exposeMethods: true, success: () => {}, failure: () => {} });
        if (active) setReady(true);
      } catch (error) {
        if (active) setWidgetError(error?.message || "Couldn't load secure sign-in. Please tap retry.");
      }
    };
    initializeWidget();
    return () => { active = false; };
  }, [widgetAttempt, step]);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const nextTarget = params.get("next");

  if (isAuthed && (step === "phone" || step === "email") && !busy) {
    const allowedNext = safeNextForRole(nextTarget, authRole);
    return <Navigate to={allowedNext || ROLE_HOME[authRole] || "/shop"} replace />;
  }

  const fail = (e) => {
    setBusy(false);
    const detail = [e?.message, e?.code, e?.error, e?.data?.message, e?.response?.data?.message]
      .filter(Boolean).join(" ");
    if (/ip[\s_-]*blocked|blocked[\s_-]*ip/i.test(detail)) {
      toast.error("MSG91 has temporarily blocked OTP requests from this network. Try another network or contact BlipOut support to clear the provider block.");
      return;
    }
    toast.error(e?.message || "Something went wrong. Please try again.");
  };
  const go = (user) => {
    const normalizedRole = String(user?.role || "").toLowerCase();
    const fallback = ROLE_HOME[normalizedRole];
    if (!fallback) {
      toast.error("We could not determine your account type. Please sign in again.");
      return nav("/login", { replace: true });
    }
    const allowedNext = safeNextForRole(nextTarget, normalizedRole);
    nav(allowedNext || fallback, { replace: true });
  };

  const sendEmailLogin = async () => {
    if (busy) return;
    if (!email.trim() || password.length < 6) return toast.error("Enter your email address and password.");
    setBusy(true);
    try {
      const res = await api.loginWithEmail(email.trim().toLowerCase(), password);
      const token = pickToken(res);
      if (!token) throw new Error("No session returned");
      const user = pickUser(res);
      localStorage.setItem(LEGAL_ACCEPTANCE_KEY, LEGAL_ACCEPTANCE_VERSION);
      signIn(token, user);
      toast.success("Welcome back");
      go(user);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    if (busy) return;
    if (!ready || !window.sendOtp) return toast.error("Secure sign-in is still loading");
    localStorage.setItem(LEGAL_ACCEPTANCE_KEY, LEGAL_ACCEPTANCE_VERSION);
    setBusy(true);
    window.sendOtp(`91${phone}`, (d) => { reqId.current = d?.message; setBusy(false); setOtp(""); setStep("otp"); setLeft(RESEND_SECS); toast.success("Code sent"); }, fail);
  };

  const resend = () => {
    if (busy || left > 0) return;
    setBusy(true);
    window.retryOtp(null, () => { setBusy(false); setOtp(""); setLeft(RESEND_SECS); toast.success("New code sent"); }, fail, reqId.current);
  };

  const verify = () => {
    if (busy || otp.length !== OTP_LEN) return;
    setBusy(true);
    window.verifyOtp(otp, async (data) => {
      try {
        const res = await api.verifyWidgetOtp(data?.message || data?.token || data);
        const token = pickToken(res);
        if (!token) throw new Error("No session returned");
        const user = pickUser(res);
        localStorage.setItem(LEGAL_ACCEPTANCE_KEY, LEGAL_ACCEPTANCE_VERSION);
        await api.acceptTnc({ role: user?.role || "customer", version: LEGAL_ACCEPTANCE_VERSION }, token).catch(() => null);
        const isPlaceholderName = !user?.name || user.name === "BlipOut User" || /^User #[0-9A-F]{4}$/i.test(user.name);
        const isNew = res?.is_new_user ?? res?.isNewUser ?? res?.new_user ?? isPlaceholderName;
        signIn(token, user);
        const isCustomer = !user?.role || user.role === "customer";
        if (isCustomer && (isNew || signup)) { pending.current = user; setStep("role"); setBusy(false); return; }
        toast.success("Welcome back");
        go(user);
      } catch (e) {
        toast.error(e.response ? errorMessage(e) : e.message);
      }
      setBusy(false);
    }, (e) => { setOtp(""); fail(e?.message ? e : { message: "Incorrect code. Please try again." }); }, reqId.current);
  };

  const finishProfile = async ({ name, storeName, storeEmail, legalName, panNumber, gstRegistered, gstin, bankAccountName, bankAccountNumber, bankIfsc, businessType, routeTermsAccepted, addressLine1, locality, city, state, pincode, spot }) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const acceptedVersion = localStorage.getItem(LEGAL_ACCEPTANCE_KEY);
    if (!token || acceptedVersion !== LEGAL_ACCEPTANCE_VERSION) {
      toast.error("Please accept the Terms and Conditions and Privacy Policy before continuing.");
      return;
    }
    const acceptedRole = role === "shop" ? "store_owner" : role === "thela" ? "thela_vendor" : "customer";
    try {
      await api.acceptTnc({ role: acceptedRole, version: acceptedVersion }, token);
    } catch (error) {
      toast.error(error.response ? errorMessage(error) : error.message);
      return;
    }
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, role }));
    if (role === "customer") {
      setBusy(true);
      try {
        await api.updateProfile({ name });
        const session = await api.session();
        const profile = pickUser(session);
        const token = localStorage.getItem(TOKEN_KEY);
        if (!profile || !token) throw new Error("Your profile was saved, but the session could not be refreshed. Please sign in again.");
        signIn(token, profile);
        toast.success(`Welcome, ${name.split(" ")[0]}`);
        go(profile);
      } catch (error) { toast.error(error.response ? errorMessage(error) : error.message); }
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      if (role === "thela") {
        await api.updateProfile({ name: storeName || name });
        await api.setProfileRole("thela_vendor");
        if (spot || locality) {
          await api.updateThelaBroadcast?.({
            isBroadcasting: true,
            ...(spot ? { lat: spot.lat, lng: spot.lng } : {}),
            ...(locality ? { area: locality } : {}),
          }).catch(() => null);
        }
        const session = await api.session();
        const profile = pickUser(session) || { ...pending.current, name: storeName || name, role: "thela_vendor" };
        signIn(localStorage.getItem(TOKEN_KEY), { ...profile, role: "thela_vendor" });
        toast.success("Thela workspace ready!");
        go({ ...profile, role: "thela_vendor" });
        setBusy(false);
        return;
      }
      await api.updateProfile({ name });
      const created = await api.createStore({
        businessName: storeName,
        legalName,
        vendorType: "KIRANA",
        description: role === "thela" ? "Independent street cart on BlipOut." : "Neighborhood store on BlipOut.",
        phone: pending.current?.phone || "",
        email: storeEmail,
        addressLine1,
        locality,
        city,
        state,
        pincode,
        billingAddress: addressLine1,
        latitude: spot.lat,
        longitude: spot.lng,
        sellerKyc: {
          legalName,
          panNumber,
          gstRegistered,
          gstin: gstRegistered ? gstin : "",
          bankAccountName,
          businessType,
          bankAccountNumber,
          bankIfsc,
          razorpayTermsAccepted: routeTermsAccepted,
          addressLine1,
          locality,
          city,
          state,
          pincode,
          latitude: spot.lat,
          longitude: spot.lng,
        },
      });
      const storeId = created?.store?.id || created?.id;
      if (!storeId) throw new Error("Your seller application could not be identified. Please contact support before resubmitting.");
      const session = await api.session();
      const profile = pickUser(session);
      const token = localStorage.getItem(TOKEN_KEY);
      if (!profile || !token) throw new Error("Your store was created, but the session could not be refreshed. Please sign in again.");
      signIn(token, profile);
      toast.success("Your seller application is submitted for verification");
      go(profile);
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };

  return (
    <div className="min-h-[60vh]">
      <ResponsiveSheet
        open
        onOpenChange={(v) => { if (!v && (step === "phone" || step === "otp")) nav("/"); }}
        dismissible={step === "phone" || step === "otp"}
        title="Sign in"
        testid="auth-sheet"
        className={step === "details" && role === "shop" ? "sm:max-w-2xl max-h-[88vh] overflow-y-auto" : ""}
      >
        <div data-testid="login-card">
          {step === "phone" && (
            <PhoneStep
              phone={phone}
              setPhone={setPhone}
              busy={busy}
              initializing={!ready && !widgetError}
              widgetError={widgetError}
              onRetryWidget={() => setWidgetAttempt((a) => a + 1)}
              onSend={send}
              signup={signup}
              setMode={setMode}
              onSwitchToEmail={() => setStep("email")}
            />
          )}
          {step === "email" && (
            <EmailLoginStep
              email={email}
              setEmail={setEmail}
              password={password}
              setPassword={setPassword}
              busy={busy}
              onSubmit={sendEmailLogin}
              onBack={() => setStep("phone")}
            />
          )}
          {step === "otp" && <OtpStep phone={phone} otp={otp} setOtp={setOtp} busy={busy} left={left} onVerify={verify} onResend={resend} onBack={() => setStep("phone")} />}
          {step === "role" && <RoleStep value={role} onChange={setRole} onNext={() => setStep("details")} />}
          {step === "details" && <DetailsStep role={role} busy={busy} user={pending.current} onBack={() => setStep("role")} onDone={finishProfile} />}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#6D7578]"><ShieldCheck className="h-3.5 w-3.5" />{step === "email" ? "Secure account sign-in · No OTP required" : "Secured by MSG91 · We never share your number"}</p>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
