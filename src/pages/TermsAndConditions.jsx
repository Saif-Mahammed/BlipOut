import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "@/lib/api";
import { ROUTES, STORAGE_KEYS, USER_ROLES, getDashboardRoute, normalizeRole } from "@/lib/app-config";
import { useUser } from "@/lib/auth-hooks";

const TERMS = {
  [USER_ROLES.CUSTOMER]: `TERMS AND CONDITIONS / TERMS OF SERVICE - CUSTOMER

1. ACCEPTANCE
By creating a BlipOut account or using BlipOut as a customer, you agree to these Terms, the Privacy Policy, applicable refund rules, platform rules, and payment terms. If you do not agree, do not use BlipOut.

2. NATURE OF PLATFORM
BlipOut is a configurable hyperlocal local-discovery and ordering platform that connects nearby users with approved local stores, kirana shops, big stores, small vendors, thela/push-cart sellers, and everyday essential sellers. BlipOut also provides platform-managed delivery support. Delivery is an operational layer that supports local commerce; BlipOut is not the seller of products listed by vendors.

3. DISCOVERY AND ORDERING
Customers only see sellers that satisfy BlipOut visibility controls, including approval, photo verification, non-blocklisted status, and serviceability rules. Product availability, pricing, stock, fulfilment, packaging, and item quality remain the responsibility of the listed seller.

4. FEES AND PAYMENTS
4.1 BlipOut may charge a platform-controlled convenience fee, currently Rs 8 unless changed through backend configuration.
4.2 Delivery fees are platform-controlled, serviceability-based, and may be calculated using distance, delivery configuration, caps, GST, or operational rules shown at checkout or applied by backend configuration.
4.3 Payments are processed by Razorpay or other approved payment providers. BlipOut does not store your full card number, UPI PIN, net banking password, or similar payment credentials.
4.4 Wallet top-ups are non-refundable except where required by law or approved by BlipOut. Wallet balances may be used for eligible future orders and are subject to wallet limits, KYC, fraud checks, and platform controls.

5. ORDERS, CANCELLATIONS, AND REFUNDS
Orders may be cancelled before acceptance where the app allows it. Once a seller confirms or preparation begins, cancellation and refund eligibility may depend on order status, seller actions, delivery status, item condition, proof photos, dispute review, and applicable law. Approved refunds are returned to the original payment method where possible, with wallet fallback when gateway refund is unavailable. Unless required by law, the platform convenience fee is non-refundable and may be retained for payment, compliance, and platform processing records. Eligible approved refunds include applicable product GST and refundable delivery/order charges.

6. DELIVERY
BlipOut controls delivery operations through its delivery systems and approved delivery partners. Vendor self-delivery is not allowed unless BlipOut explicitly enables it through platform controls. Delivery availability depends on coverage, distance, rider availability, weather, operational restrictions, and serviceability. Delivery ETAs are estimates only.

7. CUSTOMER CONDUCT
You may not place fraudulent orders, abuse refunds, harass sellers or delivery partners, submit false disputes, misuse wallet or payment flows, bypass platform fees, scrape data, or interfere with platform security.

8. BLOCKLISTS AND RESTRICTIONS
BlipOut may restrict, suspend, or blocklist customers for fraud, abuse, payment risk, operational harm, repeated disputes, safety issues, or legal violations. Restricted customers may lose access to ordering, checkout, promotions, wallet features, and transaction features.

9. COMMUNITY AND SUPPORT
Community posts, support messages, reviews, comments, disputes, and uploaded evidence must be accurate, lawful, and respectful. BlipOut may moderate or remove content that is abusive, misleading, unsafe, unlawful, or unrelated to platform operations.

10. LIMITATION OF LIABILITY
To the maximum extent permitted by Indian law, BlipOut's liability is limited to the convenience fee paid on the relevant transaction, except where liability cannot legally be limited.

11. GOVERNING LAW
These Terms are governed by the laws of India.

12. UPDATES
BlipOut may update these Terms, fees, policies, launch offers, delivery rules, wallet rules, or service features. Continued use after notification or publication constitutes acceptance.`,
  [USER_ROLES.STORE_OWNER]: `TERMS AND CONDITIONS / TERMS OF SERVICE - STORE OWNER

1. ACCEPTANCE
By registering, operating, or seeking approval for a store on BlipOut, you agree to these Terms, the Privacy Policy, vendor policies, photo verification rules, payout rules, commission rules, and applicable platform controls.

2. VENDOR CATEGORIES
BlipOut supports kirana stores and big stores under the store-owner flow. Kirana stores are small fixed-location local stores and everyday item sellers. Big stores are larger local shops, supermarkets, or larger retail vendors. BlipOut may classify, reclassify, approve, reject, or restrict stores based on documents, photos, scale, operations, and platform rules.

3. APPROVAL AND VISIBILITY
A store cannot appear publicly, go live, or receive orders unless required conditions are satisfied, including profile completion, required photo uploads, photo approval, admin approval, non-blocklisted status, and serviceability. BlipOut may reject, suspend, hide, or remove stores that fail verification or violate platform rules.

4. MANDATORY PHOTOS AND VERIFICATION
Stores must upload required verification photos such as shop front, interior, shelf, product section, or other business proof photos requested by BlipOut. BlipOut may approve, reject, request replacements, or remove photos and listings that are unclear, misleading, unsafe, or non-compliant.

5. FEES, COMMISSIONS, AND SUBSCRIPTIONS
Kirana commission is currently 2% of eligible item total unless changed through backend configuration. Big Store commission is currently 3% of eligible item total unless changed through backend configuration. Big Store subscription pricing may normally be Rs 499/month, and kirana subscription billing may be disabled or free during launch depending on platform controls. Launch-free or first-working-month offers may be modified, withdrawn, or discontinued.

6. DELIVERY
Vendor self-delivery is not allowed. BlipOut-managed delivery systems handle delivery assignment and operations. Delivery fees, caps, coverage, rider assignment, proof requirements, and operational rules are controlled by BlipOut.

7. PAYMENTS AND PAYOUTS
Customer gateway payments may be routed using Razorpay Route or another approved payout flow where enabled. You must complete payout setup before receiving direct seller payments. Internal wallet, settlement, adjustment, refund, commission, delivery fee, and payout records are maintained by BlipOut for reconciliation. Withdrawals or settlements may be delayed for disputes, fraud checks, compliance, chargebacks, or missing payout setup.

8. STORE RESPONSIBILITIES
You are responsible for listing accuracy, inventory, pricing, taxes, licences, FSSAI or municipal compliance where applicable, GST obligations where required, safe products, fulfilment, order acceptance, packaging, and truthful communication.

9. BLOCKLISTS AND SUSPENSION
BlipOut may restrict, suspend, blocklist, or remove stores for fraud, unsafe goods, repeated disputes, fake photos, non-fulfilment, abuse, legal risk, or breach of Terms. Blocklisted vendors may lose discovery visibility, order management, selling tools, and dashboard functions.

10. GOVERNING LAW
These Terms are governed by the laws of India.`,
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: `TERMS AND CONDITIONS / TERMS OF SERVICE - DELIVERY PARTNER

1. INDEPENDENT CONTRACTOR
You are an independent contractor, not an employee, agent, or representative of BlipOut.

2. ACCOUNT ACCESS
Delivery partner accounts are created or approved by BlipOut. You may not self-register unless BlipOut enables that flow, share credentials, or allow another person to use your account.

3. DELIVERY OPERATIONS
BlipOut controls delivery assignment, pickup, handover, proof requirements, route expectations, and completion status. Vendors are not allowed to self-deliver through the normal BlipOut flow.

4. MANDATORY PHOTO PROOF
At pickup and drop-off, you must photograph the package/products using the BlipOut app where required. Proof photos, timestamps, location context, and status updates may be used for disputes, safety, and payout decisions.

5. LIABILITY FOR DAMAGE
From pickup custody until delivery confirmation, you are accountable for damage, loss, spoilage, theft, or tampering.

6. CONDUCT
Professional conduct is mandatory. Harassment, violence, intoxication while on duty, or fraud results in termination.

7. EARNINGS
Delivery earnings are recorded by BlipOut and paid at agreed intervals or through approved payout flows. Payment may be withheld or adjusted for violated deliveries, missing proof, disputes, fraud, or safety violations.

8. BLOCKLISTS
Blocklisted delivery partners may lose access to assignments, delivery operations, payout features, and dashboard functions.

9. GOVERNING LAW
These Terms are governed by the laws of India.`,
  [USER_ROLES.THELA_VENDOR]: `TERMS AND CONDITIONS / TERMS OF SERVICE - SMALL VENDOR

1. SUBSCRIPTION
Small Vendor access may require a monthly subscription, currently Rs 99/month where enabled. Launch access or the first working month may be free when enabled by BlipOut. Subscriptions and free offers are platform-controlled and may change.

2. SEPARATE SMALL VENDOR FLOW
Thela vendors, push-cart sellers, mobile sellers, and small local vendors use a separate dashboard and operational flow from regular stores. Commission is currently 0% for Thela vendors unless changed by platform configuration.

3. APPROVAL AND PHOTOS
Small Vendors require admin approval and mandatory verification photos such as cart/vendor photo, product display photo, and selling setup photo. Vendors cannot go live, appear publicly, or receive customer actions unless required approval and photo conditions are satisfied.

4. LOCATION BROADCASTING AND STOP REQUESTS
The Go Live feature may broadcast your GPS location to nearby customers. You may end your broadcast at any time. Stop requests are customer requests and do not create a legal obligation to sell, wait, or deliver.

5. DELIVERY AND SELF-DELIVERY
Vendor self-delivery is not allowed through the standard BlipOut flow. BlipOut-managed delivery systems or customer pickup/stop-request flows apply where enabled.

6. COMPLIANCE
You are solely responsible for municipal, health, food-safety, tax, and vending compliance. BlipOut may request proof, restrict access, or remove non-compliant sellers.

7. CONTENT
Product listings must be accurate and not misleading. False advertising can result in termination without refund.

8. PAYMENTS AND PAYOUTS
You must complete required payout or wallet setup before receiving eligible direct payments or withdrawals. Settlements may be adjusted for refunds, disputes, fraud checks, or missing setup.

9. BLOCKLISTS
BlipOut may restrict, suspend, or blocklist Small Vendors for fraud, unsafe products, fake photos, repeated disputes, harassment, or breach of platform rules.

10. GOVERNING LAW
These Terms are governed by the laws of India.`,
};

const COOKIE_CONSENT_KEY = "blipout_cookie_consent";

function titleForRole(role) {
  return {
    [USER_ROLES.CUSTOMER]: "Customer Terms",
    [USER_ROLES.STORE_OWNER]: "Store Owner Terms",
    [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: "Delivery Partner Terms",
    [USER_ROLES.THELA_VENDOR]: "Small Vendor Terms",
  }[role] || "Terms";
}

function termsRouteForRole(role) {
  return {
    [USER_ROLES.CUSTOMER]: ROUTES.TERMS_CUSTOMER,
    [USER_ROLES.STORE_OWNER]: ROUTES.TERMS_STORE,
    [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: ROUTES.TERMS_PARTNER,
    [USER_ROLES.THELA_VENDOR]: ROUTES.TERMS_THELA,
  }[normalizeRole(role)] || ROUTES.TERMS_CUSTOMER;
}

function parseTerms(text) {
  const [heading = "", ...rest] = String(text || "").split("\n\n");
  const sections = [];

  rest.forEach((block) => {
    const [title = "", ...bodyLines] = block.split("\n");
    if (!title.trim()) return;
    sections.push({
      title: title.trim(),
      body: bodyLines.join("\n").trim(),
    });
  });

  return { heading, sections };
}

export default function TermsAndConditions({ role }) {
  const navigate = useNavigate();
  const { user } = useUser();
  const scrollRef = useRef(null);
  const [canAccept, setCanAccept] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [termsVersion, setTermsVersion] = useState("1.1-privacy-1.2");
  const [hasCookieConsent] = useState(() => {
    if (typeof window === "undefined") return true;
    return Boolean(window.localStorage.getItem(COOKIE_CONSENT_KEY));
  });
  const text = useMemo(() => TERMS[role] || TERMS[USER_ROLES.CUSTOMER], [role]);
  const parsedTerms = useMemo(() => parseTerms(text), [text]);
  const showAcceptance = Boolean(user?.id);
  const reserveCookieSpace = !hasCookieConsent;
  const signedInRole = useMemo(() => {
    if (!user?.id || typeof window === "undefined") return null;
    return normalizeRole(
      user?.role ||
        user?.publicMetadata?.role ||
        window.localStorage.getItem(STORAGE_KEYS.USER_ROLE) ||
        USER_ROLES.CUSTOMER,
    );
  }, [user]);

  useEffect(() => {
    if (!signedInRole || signedInRole === role) return;
    navigate(termsRouteForRole(signedInRole), { replace: true });
  }, [navigate, role, signedInRole]);

  useEffect(() => {
    let alive = true;
    apiRequest("/api/v1/public/config")
      .then((response) => {
        const version = response?.data?.platformConfig?.terms_current_version;
        if (alive && version) setTermsVersion(version);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const progress = Math.min(100, Math.round((el.scrollTop / maxScroll) * 100));
    setReadProgress(progress);
    setCanAccept(el.scrollTop + el.clientHeight >= el.scrollHeight - 50);
  };

  const accept = async () => {
    await apiRequest("/api/v1/public/auth/tnc/accept", {
      method: "POST",
      body: { userId: user?.id, role, version: termsVersion },
    });
    localStorage.setItem(`${STORAGE_KEYS.TNC_ACCEPTED}_${role}`, "true");
    localStorage.setItem(`${STORAGE_KEYS.TNC_ACCEPTED}_${role}_version`, termsVersion);
    localStorage.setItem(`${STORAGE_KEYS.PRIVACY_ACCEPTED}_${role}`, "true");
    navigate(getDashboardRoute(role), { replace: true });
  };

  return (
    <main className={`min-h-screen bg-[linear-gradient(180deg,#f8f7ff_0%,#faf8ff_46%,#ffffff_100%)] px-2 pt-2 text-[#131b2e] sm:px-6 sm:pt-8 ${reserveCookieSpace ? "pb-20 sm:pb-24" : "pb-2 sm:pb-8"}`}>
      <section className={`mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#131b2e]/10 bg-white shadow-[0_24px_80px_rgba(30,22,51,0.10)] ${reserveCookieSpace ? "h-[calc(100dvh-6.5rem)] sm:h-[calc(100dvh-10rem)]" : "h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-4rem)]"}`}>
        <div className="shrink-0 border-b border-[#131b2e]/10 px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm text-[#464555]">
            <Link to="/" className="shrink-0 rounded-full px-2 py-1 transition-colors hover:bg-[#e2e7ff] hover:text-[#4f46e5]">Home</Link>
          <span>/</span>
            <span className="truncate font-semibold text-[#131b2e]">{titleForRole(role)}</span>
          </nav>
        </div>

        <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[320px_1fr]">
          <aside className="shrink-0 border-b border-[#131b2e]/10 bg-[#ffffff] px-4 py-4 sm:px-6 sm:py-5 lg:border-b-0 lg:border-r lg:px-8 lg:py-8">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#131b2e]/10 bg-white px-4 text-sm font-semibold text-[#283044] transition-colors hover:border-[#4f46e5] hover:text-[#4f46e5]"
            >
              <ArrowLeft size={16} />
              Back
            </button>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-[#4f46e5] sm:mt-5 sm:text-xs">
              Terms 1.1 · Privacy 1.2
            </p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-[-0.02em] text-[#131b2e] sm:mt-3 sm:text-4xl lg:text-[42px]">
              {titleForRole(role)}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#464555] sm:mt-4">
              {showAcceptance
                ? "Read the terms and privacy summary before entering BlipOut. Payment, wallet, delivery, uploads, notifications, support, and assistant data are covered here."
                : "Public legal reference for BlipOut users, vendors, and delivery partners. Sign in or sign up to accept the policy during onboarding."}
            </p>
            <div className="mt-4 hidden gap-3 text-sm sm:grid lg:mt-5">
              <div className="flex items-start gap-3 rounded-lg border border-[#4f46e5]/10 bg-white p-3">
                <FileText className="mt-0.5 shrink-0 text-[#4f46e5]" size={18} />
                <span className="text-[#4c4863]">Role-specific terms for your account.</span>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-[#4f46e5]/10 bg-white p-3">
                <ShieldCheck className="mt-0.5 shrink-0 text-[#0f766e]" size={18} />
                <span className="text-[#4c4863]">Privacy policy acceptance is recorded together.</span>
              </div>
            </div>
            <div className="mt-4 sm:mt-6">
              <div className="flex items-center justify-between text-xs font-semibold text-[#464555]">
                <span>{showAcceptance && canAccept ? "Ready to accept" : "Read progress"}</span>
                <span>{canAccept ? "100%" : `${readProgress}%`}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#eceaf8]">
                <div
                  className="h-full rounded-full bg-[#4f46e5] transition-all duration-200"
                  style={{ width: `${canAccept ? 100 : readProgress}%` }}
                />
              </div>
            </div>
          </aside>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              ref={scrollRef}
              data-terms-scroll
              onScroll={onScroll}
              className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-8"
            >
              <div className="mx-auto max-w-3xl">
                <div className="rounded-lg border border-[#4f46e5]/10 bg-[#f2f3ff] p-4 sm:p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#4f46e5]">
                    {parsedTerms.heading}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#4c4863] sm:text-base sm:leading-7">
                    You must read and accept these Terms together with the BlipOut Privacy Policy before using BlipOut. The Privacy Policy covers account data, contact details, delivery/location data, uploads, Razorpay payment references, Android push notifications, assistant conversations, and data deletion requests.
                  </p>
                </div>

                <div className={`mt-4 space-y-3 sm:mt-5 sm:space-y-4 ${showAcceptance ? "pb-24" : "pb-4"}`}>
                  {parsedTerms.sections.map((section) => (
                    <section
                      key={section.title}
                      className="rounded-lg border border-[#131b2e]/10 bg-white p-4 shadow-[0_8px_24px_rgba(30,22,51,0.04)] sm:p-5"
                    >
                      <h2 className="text-base font-semibold leading-6 text-[#131b2e] sm:text-lg">
                        {section.title}
                      </h2>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#4c4863] sm:text-base sm:leading-7">
                        {section.body}
                      </p>
                    </section>
                  ))}
                </div>
              </div>
            </div>

            {showAcceptance ? (
            <div className="sticky bottom-0 z-20 shrink-0 border-t border-[#131b2e]/10 bg-white/95 px-4 py-3 shadow-[0_-18px_45px_rgba(30,22,51,0.08)] backdrop-blur sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-[#464555]">
                  <CheckCircle2 size={18} className={canAccept ? "text-[#0f766e]" : "text-[#a0a4b8]"} />
                  {canAccept ? "Ready to accept" : "Scroll to the bottom to accept"}
                </div>
                <button
                  type="button"
                  disabled={!canAccept}
                  onClick={accept}
                  className="min-h-12 w-full rounded-lg bg-[#4f46e5] px-5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(108,92,231,0.28)] transition-all hover:bg-[#3525cd] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[310px]"
                >
                  Accept Terms & Privacy Policy
                </button>
              </div>
            </div>
            ) : null}
          </div>
        </div>
      </section>
    </main>
  );
}
