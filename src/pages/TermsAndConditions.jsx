import { useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "@/lib/api";
import { ROUTES, STORAGE_KEYS, USER_ROLES, getDashboardRoute } from "@/lib/app-config";
import { useUser } from "@/lib/auth";

const TERMS = {
  [USER_ROLES.CUSTOMER]: `TERMS OF USE - CUSTOMER

1. ACCEPTANCE
By creating a BlipOut account as a customer, you agree to these Terms in full. If you do not agree, do not use the platform.

2. NATURE OF PLATFORM
BlipOut is a technology intermediary connecting customers with local stores and independent delivery partners. BlipOut is not a retailer, delivery operator, or food service provider. BlipOut does not own or sell any products listed on the platform. Your purchase is a contract between you and the store.

3. FEES AND PAYMENTS
3.1 A platform convenience fee of Rs 8 plus GST at 18% (total Rs 9.44) applies to every order placed through BlipOut. This fee is non-refundable once an order is placed.
3.2 Payments are processed by Razorpay Payment Solutions Pvt. Ltd. BlipOut does not store your card, UPI, or bank credentials.
3.3 Wallet top-ups are non-refundable but your wallet balance carries forward indefinitely and may be used on future orders.
3.4 All prices displayed on the platform are inclusive of the store's listed price. Delivery fees are not shown to customers and are borne by the store.

4. ORDERS, CANCELLATIONS, AND REFUNDS
Orders may be cancelled before a store confirms acceptance. Once confirmed, cancellations are subject to the store's cancellation policy. Refunds for valid cancellations are credited to your BlipOut wallet within 2 business days.

5. DELIVERY
Deliveries are performed by independent partners, not BlipOut employees. Delivery ETAs are estimates only. You are responsible for ensuring someone is available at the delivery address.

6. PROHIBITED CONDUCT
You may not place fraudulent orders, abuse refunds, harass store owners or delivery partners, or circumvent platform fees.

7. LIMITATION OF LIABILITY
To the maximum extent permitted by Indian law, BlipOut's liability is limited to the convenience fee paid on the relevant transaction.

8. GOVERNING LAW
These Terms are governed by the laws of India.

9. UPDATES
BlipOut may update these Terms. Continued use after notification constitutes acceptance.`,
  [USER_ROLES.STORE_OWNER]: `TERMS OF USE - STORE OWNER

1. ACCEPTANCE
By registering a store on BlipOut, you agree to these Terms in full.

2. STORE ACTIVATION
Store activation pricing, launch-free offers, and first-working-month benefits are controlled by BlipOut Admin. If a paid activation is shown at checkout, it is non-refundable once paid. If launch-free mode is enabled, the amount due at activation is Rs 0 for the eligible launch period.

3. DELIVERY FEE
A per-order delivery fee of Rs 2 per 100 metres (minimum Rs 2) is charged to you as store owner. GST at 5% applies. This fee is deducted from payout and is not visible to customers.

4. PAYOUTS
Net order value after delivery fee and platform deductions is credited to your BlipOut store wallet. Wallet withdrawal is processed manually by BlipOut at agreed intervals.

5. YOUR RESPONSIBILITIES
You are responsible for listing accuracy, fulfilment, registrations, FSSAI licences where applicable, and GST registration if required by law.

6. SUSPENSION
BlipOut may suspend or remove a store for high dispute rates, fraud, or breach of Terms. The onboarding fee is not refunded.

7. GOVERNING LAW
These Terms are governed by the laws of India.`,
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: `TERMS OF USE - DELIVERY PARTNER

1. INDEPENDENT CONTRACTOR
You are an independent contractor, not an employee, agent, or representative of BlipOut.

2. ACCOUNT ACCESS
Delivery partner accounts are created exclusively by BlipOut. You may not self-register or share credentials.

3. MANDATORY PHOTO PROOF
At pickup and drop-off, you must photograph the package/products using the BlipOut app. Both photographs are binding records of goods at handover.

4. LIABILITY FOR DAMAGE
From pickup custody until delivery confirmation, you are accountable for damage, loss, spoilage, theft, or tampering.

5. CONDUCT
Professional conduct is mandatory. Harassment, violence, intoxication while on duty, or fraud results in termination.

6. EARNINGS
Delivery earnings are recorded by BlipOut and paid externally at agreed intervals. Payment may be withheld for violated deliveries.

7. GOVERNING LAW
These Terms are governed by the laws of India.`,
  [USER_ROLES.THELA_VENDOR]: `TERMS OF USE - SMALL VENDOR

1. SUBSCRIPTION
Access requires a monthly subscription of Rs 99 (GST inclusive at 18%; base Rs 83.90 + GST Rs 15.10). Subscriptions are non-refundable. If your subscription lapses, broadcasting is disabled until renewal.

2. LOCATION BROADCASTING
The Go Live feature broadcasts your GPS location to customers within approximately 75 metres. You may end your broadcast at any time.

3. STOP REQUESTS
Nearby subscribed customers may send a Stop request. It is a customer request, not a legal obligation.

4. COMPLIANCE
You are solely responsible for municipal, health, and food-safety compliance. BlipOut does not verify permits or licences.

5. CONTENT
Product listings must be accurate and not misleading. False advertising can result in termination without refund.

6. GOVERNING LAW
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
  const [hasCookieConsent] = useState(() => {
    if (typeof window === "undefined") return true;
    return Boolean(window.localStorage.getItem(COOKIE_CONSENT_KEY));
  });
  const text = useMemo(() => TERMS[role] || TERMS[USER_ROLES.CUSTOMER], [role]);
  const parsedTerms = useMemo(() => parseTerms(text), [text]);
  const reserveCookieSpace = !hasCookieConsent;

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
      body: { userId: user?.id, role, version: "1.0-privacy-1.1" },
    });
    localStorage.setItem(`${STORAGE_KEYS.TNC_ACCEPTED}_${role}`, "true");
    localStorage.setItem(`${STORAGE_KEYS.PRIVACY_ACCEPTED}_${role}`, "true");
    navigate(getDashboardRoute(role), { replace: true });
  };

  return (
    <main className={`min-h-screen bg-[linear-gradient(180deg,#f8f7ff_0%,#f5f6fa_46%,#ffffff_100%)] px-2 pt-2 text-[#1e1633] sm:px-6 sm:pt-8 ${reserveCookieSpace ? "pb-20 sm:pb-24" : "pb-2 sm:pb-8"}`}>
      <section className={`mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#1e1633]/10 bg-white shadow-[0_24px_80px_rgba(30,22,51,0.10)] ${reserveCookieSpace ? "h-[calc(100dvh-6.5rem)] sm:h-[calc(100dvh-10rem)]" : "h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-4rem)]"}`}>
        <div className="shrink-0 border-b border-[#1e1633]/10 px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm text-[#6f7291]">
            <Link to="/" className="shrink-0 rounded-full px-2 py-1 transition-colors hover:bg-[#f1eeff] hover:text-[#6c5ce7]">Home</Link>
          <span>/</span>
            <span className="truncate font-semibold text-[#1e1633]">{titleForRole(role)}</span>
          </nav>
        </div>

        <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[320px_1fr]">
          <aside className="shrink-0 border-b border-[#1e1633]/10 bg-[#fbfbff] px-4 py-4 sm:px-6 sm:py-5 lg:border-b-0 lg:border-r lg:px-8 lg:py-8">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#1e1633]/10 bg-white px-4 text-sm font-semibold text-[#2a2147] transition-colors hover:border-[#6c5ce7] hover:text-[#6c5ce7]"
            >
              <ArrowLeft size={16} />
              Back
            </button>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6c5ce7] sm:mt-5 sm:text-xs">
              Terms 1.0 · Privacy 1.1
            </p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-[-0.02em] text-[#1e1633] sm:mt-3 sm:text-4xl lg:text-[42px]">
              {titleForRole(role)}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#6f7291] sm:mt-4">
              Read the terms and privacy summary before entering BlipOut. Payment, wallet, delivery, uploads, notifications, support, and assistant data are covered here.
            </p>
            <div className="mt-4 hidden gap-3 text-sm sm:grid lg:mt-5">
              <div className="flex items-start gap-3 rounded-lg border border-[#6c5ce7]/10 bg-white p-3">
                <FileText className="mt-0.5 shrink-0 text-[#6c5ce7]" size={18} />
                <span className="text-[#4c4863]">Role-specific terms for your account.</span>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-[#6c5ce7]/10 bg-white p-3">
                <ShieldCheck className="mt-0.5 shrink-0 text-[#0f766e]" size={18} />
                <span className="text-[#4c4863]">Privacy policy acceptance is recorded together.</span>
              </div>
            </div>
            <div className="mt-4 sm:mt-6">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6f7291]">
                <span>{canAccept ? "Ready to accept" : "Read progress"}</span>
                <span>{canAccept ? "100%" : `${readProgress}%`}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#eceaf8]">
                <div
                  className="h-full rounded-full bg-[#6c5ce7] transition-all duration-200"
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
                <div className="rounded-lg border border-[#6c5ce7]/10 bg-[#f7f5ff] p-4 sm:p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6c5ce7]">
                    {parsedTerms.heading}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#4c4863] sm:text-base sm:leading-7">
                    You must read and accept these Terms together with the BlipOut Privacy Policy before using BlipOut. The Privacy Policy covers account data, contact details, delivery/location data, uploads, Razorpay payment references, Android push notifications, assistant conversations, and data deletion requests.
                  </p>
                </div>

                <div className="mt-4 space-y-3 pb-24 sm:mt-5 sm:space-y-4">
                  {parsedTerms.sections.map((section) => (
                    <section
                      key={section.title}
                      className="rounded-lg border border-[#1e1633]/10 bg-white p-4 shadow-[0_8px_24px_rgba(30,22,51,0.04)] sm:p-5"
                    >
                      <h2 className="text-base font-semibold leading-6 text-[#1e1633] sm:text-lg">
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

            <div className="sticky bottom-0 z-20 shrink-0 border-t border-[#1e1633]/10 bg-white/95 px-4 py-3 shadow-[0_-18px_45px_rgba(30,22,51,0.08)] backdrop-blur sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-[#6f7291]">
                  <CheckCircle2 size={18} className={canAccept ? "text-[#0f766e]" : "text-[#a0a4b8]"} />
                  {canAccept ? "Ready to accept" : "Scroll to the bottom to accept"}
                </div>
                <button
                  type="button"
                  disabled={!canAccept}
                  onClick={accept}
                  className="min-h-12 w-full rounded-lg bg-[#6c5ce7] px-5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(108,92,231,0.28)] transition-all hover:bg-[#5b4bd6] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[310px]"
                >
                  Accept Terms & Privacy Policy
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
