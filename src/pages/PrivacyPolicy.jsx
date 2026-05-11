import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/app-config";

const COOKIE_CONSENT_KEY = "blipout_cookie_consent";

const sections = [
  {
    title: "1. Information We Collect",
    body: [
      "Account data such as your name, role, login details, saved addresses, store profile information, vendor category, approval status, payout setup status, and support history.",
      "Contact details such as email address and phone number when you provide them for account access, orders, delivery coordination, support, or store operations.",
      "Delivery and location data, including saved addresses, approximate or precise location when you choose to share it, nearby-store discovery, order pickup and drop-off details, and delivery status updates.",
      "Camera, gallery, and upload data such as product photos, shop front photos, shop interior photos, cart/vendor photos, product display photos, delivery proof photos, issue photos, dispute evidence, and other files you submit through BlipOut.",
      "Order, wallet, payment, payout, commission, delivery fee, convenience fee, refund, settlement, and adjustment records, including payment references handled by Razorpay. BlipOut does not store your full card, UPI PIN, net banking password, or similar payment credentials.",
      "Device and app data such as device type, browser or app version, crash and error context, IP-derived security signals, notification token, and basic usage events needed to run and protect the service.",
      "Support, dispute, and AI assistant conversations, including messages sent to BlipOut support or to the BlipOut Assistant. Assistant prompts may be sent to Gemini or Groq to generate responses.",
    ],
  },
  {
    title: "2. How We Use Information",
    body: [
      "We use this information to create and secure accounts, show nearby approved vendors, process orders, coordinate BlipOut-managed delivery, support customers, vendors, and delivery partners, resolve disputes, prevent abuse, improve reliability, and comply with applicable law.",
      "Location data is used to show local stores and small vendors, calculate serviceability and delivery context, support stop requests where enabled, and help complete orders. We do not use location data for unrelated advertising.",
      "Camera, gallery, and proof photo uploads are used for store setup, vendor approval, product listings, delivery verification, customer support, moderation, fraud prevention, and dispute review.",
    ],
  },
  {
    title: "3. Payments",
    body: [
      "Payments are processed through Razorpay. Razorpay may collect and process payment information under its own terms and privacy policy.",
      "BlipOut stores order totals, wallet records, payout setup status, settlement status, commission snapshots, transaction identifiers, and payment references required for receipts, refunds, reconciliation, fraud prevention, customer support, vendor earnings, and accounting.",
      "For seller payouts, we may store non-sensitive payout setup information such as Razorpay linked account identifiers, payout account name, UPI ID, bank account last four digits, IFSC last four digits, setup timestamps, and related metadata. Full bank account credentials are not displayed back to users.",
    ],
  },
  {
    title: "4. Push Notifications",
    body: [
      "BlipOut uses Firebase Cloud Messaging only for Android push notifications, such as order updates, delivery alerts, account updates, and support notifications.",
      "You can control notification permission from your device settings. Disabling notifications may limit real-time order alerts.",
    ],
  },
  {
    title: "5. AI Assistant",
    body: [
      "If you use the BlipOut Assistant, your messages and relevant order or store context may be sent to Gemini or Groq so the assistant can respond.",
      "Do not send sensitive payment credentials, government IDs, or private information that is not needed for support. Assistant conversations may be reviewed to improve safety, support quality, and service reliability.",
    ],
  },
  {
    title: "6. Sharing",
    body: [
      "We do not sell personal data. We share data only when needed to operate BlipOut, including with payment processors, hosting and database providers, maps and location providers, notification providers, AI assistant providers, analytics or reliability tools, and support operations.",
      "Customers, store owners, and delivery partners may see limited information necessary to complete an order, such as store details, delivery address, order items, order status, and contact or support details where required.",
      "BlipOut administrators and authorized operational staff may review account, vendor, photo, order, wallet, payout, community, blocklist, support, and audit records through internal control systems for approval, moderation, support, safety, and reconciliation.",
    ],
  },
  {
    title: "7. Retention",
    body: [
      "We keep account, order, payment reference, support, dispute, and compliance records for as long as needed to operate the service, meet legal obligations, resolve disputes, and prevent fraud.",
      "Uploaded vendor verification photos, delivery proof photos, community moderation records, blocklist records, payout records, and dispute materials are retained while needed for verification, support, legal, tax, accounting, safety, or fraud-prevention reasons. We delete or anonymize data when it is no longer required.",
    ],
  },
  {
    title: "8. Security",
    body: [
      "We use safeguards such as HTTPS/TLS, hashed passwords, signed sessions, access controls, validation, rate limiting, logging, and operational monitoring. No online service can guarantee absolute security, but we work to protect BlipOut data responsibly.",
    ],
  },
  {
    title: "9. Vendor Verification, Visibility, and Blocklists",
    body: [
      "BlipOut uses vendor profile information, required photos, approval status, photo review status, blocklist status, and operational configuration to decide whether a vendor can appear publicly, go live, receive orders, or use seller tools.",
      "If an account is blocklisted or restricted, related data may be retained for fraud prevention, safety, enforcement, dispute handling, and legal compliance.",
    ],
  },
  {
    title: "10. Your Choices and Data Deletion",
    body: [
      "You may request access, correction, or deletion of your personal data from the BlipOut delete account page, by emailing contact@blipout.com, or by calling 7989228853 from the phone number linked to your BlipOut account.",
      "Deletion requests may require identity verification. Some records may be retained where required for legal, tax, fraud-prevention, payment, dispute, or safety obligations.",
    ],
  },
  {
    title: "11. Children",
    body: [
      "BlipOut is intended for users who can lawfully use local commerce, delivery, and payment services. We do not knowingly collect personal data from children where parental consent is required by law.",
    ],
  },
  {
    title: "12. Changes",
    body: [
      "We may update this Privacy Policy as BlipOut evolves, including changes to vendor categories, payments, wallet features, delivery controls, community features, subscriptions, or launch offers. Material changes will be posted here and may also be communicated by email, in-app notice, or another appropriate channel.",
    ],
  },
  {
    title: "13. Contact",
    body: [
      "For privacy questions, corrections, or deletion requests, email contact@blipout.com or call 7989228853.",
      "Grievance Officer: BlipOut Grievance Officer, contact@blipout.com. The public landing page may show the current officer details from platform configuration.",
    ],
  },
];

export default function PrivacyPolicy() {
  const navigate = useNavigate();
  const [hasCookieConsent] = useState(() => {
    if (typeof window === "undefined") return true;
    return Boolean(window.localStorage.getItem(COOKIE_CONSENT_KEY));
  });
  const reserveCookieSpace = !hasCookieConsent;

  return (
    <main className={`min-h-screen bg-[#f5f6fa] px-4 pt-6 text-[#36314f] sm:pt-10 ${reserveCookieSpace ? "pb-24 sm:pb-28" : "pb-6 sm:pb-10"}`}>
      <article className="mx-auto max-w-4xl rounded-lg border border-[#e7e5f2] bg-white p-5 shadow-[0_18px_50px_rgba(27,20,51,0.08)] sm:p-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-[#6f7291]">
          <Link to="/" className="hover:text-[#6c5ce7]">Home</Link>
          <span>/</span>
          <span className="font-semibold text-[#1e1633]">Privacy Policy</span>
        </nav>
        <button
          className="min-h-12 rounded-full border border-[#dedbef] px-5 font-semibold text-[#1e1633] transition hover:border-[#6c5ce7] hover:text-[#6c5ce7]"
          onClick={() => navigate(-1)}
          type="button"
        >
          Back
        </button>

        <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#6c5ce7]">
          Version 1.2 - Effective 9 May 2026
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#1e1633] sm:text-5xl">
          BlipOut Privacy Policy
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-[#6f7291]">
          BlipOut operates a hyperlocal local-discovery, ordering, BlipOut-managed
          delivery, support, wallet, payout, and vendor management platform. This
          policy explains what information we collect, how we use it, and how you
          can request deletion of your data.
        </p>
        <p className="mt-3 max-w-3xl text-base leading-8 text-[#6f7291]">
          Anyone who creates a BlipOut account, lists a store, accepts delivery
          work, contacts support, or uses BlipOut must accept this Privacy
          Policy together with the applicable Terms before using the service.
        </p>
        <Link
          className={`mt-5 inline-flex min-h-12 items-center justify-center rounded-2xl bg-[#1e1633] px-5 font-bold text-white transition hover:bg-[#2a2147] ${reserveCookieSpace ? "mb-14 sm:mb-0" : ""}`}
          to={ROUTES.DELETE_ACCOUNT}
        >
          Request account deletion
        </Link>

        <div className="mt-8 space-y-7">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1e1633]">
                {section.title}
              </h2>
              <div className="mt-3 space-y-3 text-base leading-8 text-[#4c4863]">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
