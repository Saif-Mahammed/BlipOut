import { useMemo, useRef, useState } from "react";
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

function titleForRole(role) {
  return {
    [USER_ROLES.CUSTOMER]: "Customer Terms",
    [USER_ROLES.STORE_OWNER]: "Store Owner Terms",
    [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: "Delivery Partner Terms",
    [USER_ROLES.THELA_VENDOR]: "Small Vendor Terms",
  }[role] || "Terms";
}

export default function TermsAndConditions({ role }) {
  const navigate = useNavigate();
  const { user } = useUser();
  const scrollRef = useRef(null);
  const [canAccept, setCanAccept] = useState(false);
  const text = useMemo(() => TERMS[role] || TERMS[USER_ROLES.CUSTOMER], [role]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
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
    <main className="min-h-screen bg-[#f5f6fa] px-4 py-6">
      <section className="mx-auto max-w-3xl rounded-lg bg-white p-5 shadow-sm">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-[#6f7291]">
          <Link to="/" className="hover:text-[#6c5ce7]">Home</Link>
          <span>/</span>
          <span className="font-semibold text-[#1e1633]">{titleForRole(role)}</span>
        </nav>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#6c5ce7]">
          Terms version 1.0 - Privacy version 1.1
        </p>
        <h1 className="mt-3 text-3xl font-bold">{titleForRole(role)}</h1>
        <p className="mt-3 text-sm leading-6 text-[#6f7291]">
          You must read and accept these Terms together with the BlipOut Privacy
          Policy before using BlipOut. The Privacy Policy covers account data,
          contact details, delivery/location data, uploads, Razorpay payment
          references, Android push notifications, assistant conversations, and
          data deletion requests.
        </p>
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="mt-5 h-[58vh] overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#1e1633]/10 bg-[#fbfbff] p-4 leading-7 text-[#36314f]"
        >
          {text}
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#6f7291]">
            {canAccept ? "Ready to accept" : "Scroll to the bottom to accept"}
          </p>
          <button
            type="button"
            disabled={!canAccept}
            onClick={accept}
            className="min-h-12 rounded-full bg-[#6c5ce7] px-5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            I Have Read and Accept the Terms and Privacy Policy
          </button>
        </div>
      </section>
    </main>
  );
}
