import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";

const PRIVACY_SECTIONS = [
  {
    title: "Information we collect",
    paragraphs: [
      "We collect account details such as your name, phone number, email address, chosen account role, and sign-in verification records. MSG91 verifies one-time passcodes; BlipOut receives the verified identifier and does not receive your OTP itself.",
      "If you use store features, we collect the business details, contact information, address, opening status, product listings, inventory, photos, and optional storefront location or specials that you submit.",
      "When you browse or place an order, we process the items, quantities, selected store, fulfillment choice, order status, saved address, support messages, and relevant payment or wallet records. Razorpay processes payment credentials; BlipOut does not store your full card number, UPI PIN, or banking password.",
      "We also receive technical and security data such as device and browser details, app version, request logs, crash reports, and notification tokens needed to operate and protect the service.",
    ],
  },
  {
    title: "How we use information",
    paragraphs: [
      "We use information to create and secure accounts, show nearby stores, maintain listings, process orders and payments, provide support, manage refunds and disputes, prevent abuse, and meet legal and accounting obligations.",
      "Location is used when you choose to share it for nearby-store discovery, directions, serviceability, or a store listing. BlipOut does not use location to monitor deliveries.",
      "Photos and uploads are used for product listings, store setup, inventory tools, moderation, and support requests, depending on the feature you choose.",
    ],
  },
  {
    title: "Stores and fulfillment",
    paragraphs: [
      "When you place an order, we share the information needed to fulfill it with the selected store, such as your order items, contact details, and chosen fulfillment information.",
      "Each store is responsible for preparing and fulfilling its orders, including any delivery it chooses to arrange. BlipOut does not arrange or manage delivery; contact the store about its fulfillment options.",
    ],
  },
  {
    title: "Service providers and sharing",
    paragraphs: [
      "We use service providers to operate BlipOut, including MSG91 for OTP verification, Razorpay for payment processing, Firebase Cloud Messaging for push notifications, and hosting and infrastructure providers for the website, API, database, and cache.",
      "If you use AI features, the relevant prompt, image, or product details may be sent to OpenAI, our primary AI provider, or Gemini when the configured fallback is used. Do not include sensitive personal or payment information in AI prompts.",
      "We may disclose information when required by law, to protect users or the service, or to investigate fraud, security incidents, and disputes. We do not sell personal information.",
    ],
  },
  {
    title: "Payments and notifications",
    paragraphs: [
      "Razorpay handles payment credentials under its own terms and privacy practices. BlipOut retains transaction references, order totals, wallet entries, and refund records needed for reconciliation and support.",
      "If you enable notifications, we use your device notification token to send service messages such as account, order, and support updates. You can turn notifications off in your device or browser settings.",
    ],
  },
  {
    title: "Retention and account choices",
    paragraphs: [
      "We keep information while it is needed to provide the service, meet legal and accounting requirements, resolve disputes, and protect the platform. Retention periods vary by record type.",
      "You can request access, correction, or account deletion through your account settings or by contacting us. Some transaction records may need to be retained where the law requires it.",
    ],
  },
  {
    title: "Security, children, and updates",
    paragraphs: [
      "We use access controls and technical safeguards intended to protect information. No internet service can guarantee absolute security; contact us promptly if you believe your account has been compromised.",
      "BlipOut is not intended for children under 18. We do not knowingly create accounts for children under 18.",
      "We may update this policy when the service or applicable requirements change. The effective date and version are shown at the top of this page.",
    ],
  },
];

const TERMS_SECTIONS = [
  {
    title: "1. Using BlipOut",
    paragraphs: [
      "BlipOut is strictly a hyperlocal discovery and payment-facilitation intermediary. We do not own, stock, sell, package, or control store inventory. By accessing the service, you agree to these Terms and the Privacy Policy. If you do not agree, do not use BlipOut.",
      "You must provide accurate account information, keep your sign-in details secure, and use the service lawfully. You are responsible for activity on your account.",
    ],
  },
  {
    title: "2. Stores, listings, and products",
    paragraphs: [
      "Stores and sellers are responsible for their listings, prices, inventory, product descriptions, quality, packaging, preparation, and compliance with applicable laws. A listing on BlipOut does not make BlipOut the seller of that product.",
      "Store owners must keep business and product information accurate and must not list unlawful, unsafe, counterfeit, or prohibited products.",
    ],
  },
  {
    title: "3. Orders and fulfillment",
    paragraphs: [
      "An order is subject to store availability and confirmation. The app may show order status and store handoff information to help you understand the order process.",
      "Stores handle fulfillment and may offer pickup or arrange delivery independently. BlipOut does not arrange or manage delivery; contact the store about an option it offers.",
    ],
  },
  {
    title: "4. Payments, cancellations, and refunds",
    paragraphs: [
      "Payments may be processed by Razorpay or another provider shown at checkout. Payment-provider terms also apply. Wallet credits and debits are recorded by BlipOut and may be subject to verification and platform limits.",
      "A store is asked to accept a paid order within 10 minutes. Eligible unsettled payments may remain on a protected settlement hold while the store prepares the order and during the stated issue window. A store must confirm the customer handoff using the 4-digit delivery code before settlement can be released. Cancellation and refund eligibility is described in the Refund and Cancellation Policy; provider or bank processing times may vary.",
    ],
  },
  {
    title: "5. AI and user content",
    paragraphs: [
      "AI tools and product-scanning features provide assistance and may make mistakes. Review generated product details, prices, and inventory before publishing them. AI output is not professional advice.",
      "You are responsible for content, images, reviews, and messages you submit. You must have the right to submit them and must not use BlipOut to harass, deceive, infringe rights, or interfere with the service.",
    ],
  },
  {
    title: "6. Availability and account restrictions",
    paragraphs: [
      "We may update, suspend, or discontinue features, and may restrict an account for fraud, security threats, unlawful conduct, or repeated misuse. We will provide notices where required by law.",
      "We work to keep BlipOut available, but do not promise uninterrupted or error-free service. Nothing in these Terms limits rights or remedies that cannot be limited under applicable law.",
    ],
  },
  {
    title: "7. Governing law and contact",
    paragraphs: [
      "These Terms are governed by the laws of India, subject to any consumer rights that apply to you. For account or policy questions, contact contact@blipout.com.",
      "Effective date: 30 November 2026. We may revise these Terms and will update the version and date on this page.",
    ],
  },
];

function LegalPage({ kind, title, intro, sections }) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#F8FAFC] px-4 py-6 text-[#22252A] sm:px-6 sm:py-10">
      <article className="mx-auto max-w-4xl rounded-3xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-[0_16px_50px_rgba(34, 37, 42,0.06)] sm:p-9 lg:p-12">
        <Link to="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-[#4E5659] transition hover:text-slate-950">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to BlipOut
        </Link>
        <div className="mt-8 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#6D7578]">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" /> BlipOut · {kind} · Version 1.0 · 30 November 2026
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-[#4E5659]">{intro}</p>
        <div className="mt-8 space-y-4 sm:mt-10 sm:space-y-5">
          {sections.map((section) => (
            <section key={section.title} className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 sm:p-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-950 sm:text-xl">{section.title}</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-[#4E5659] sm:text-base">
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-[#CFD6D4] pt-6 text-sm font-semibold">
          {kind === "Privacy Policy" ? <Link className="text-[#353B3E] underline underline-offset-4 hover:text-slate-950" to="/terms">Read Terms and Conditions</Link> : <Link className="text-[#353B3E] underline underline-offset-4 hover:text-slate-950" to="/privacy">Read Privacy Policy</Link>}
          <Link className="text-[#353B3E] underline underline-offset-4 hover:text-slate-950" to="/">Return to acceptance</Link>
        </div>
      </article>
    </main>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalPage
      kind="Privacy Policy"
      title="Your privacy at BlipOut"
      intro="This policy explains what information BlipOut uses to support local discovery and orders, and the choices available to you."
      sections={PRIVACY_SECTIONS}
    />
  );
}

export function TermsAndConditions() {
  return (
    <LegalPage
      kind="Terms and Conditions"
      title="Terms and Conditions"
      intro="These Terms describe how customers, store owners, and sellers may use BlipOut. Please review them together with the Privacy Policy before continuing."
      sections={TERMS_SECTIONS}
    />
  );
}

const REFUND_SECTIONS = [
  { title: "Seller acceptance", paragraphs: ["Stores are expected to accept a paid order within 10 minutes. If a seller does not accept within that period, the system may cancel the order and initiate a refund to the original payment method or wallet as applicable."] },
  { title: "Cancellation and issue review", paragraphs: ["Customers may cancel while the order is eligible in the app. Once preparation begins, contact the store or raise an order issue ticket. Opening an eligible issue ticket places the order into disputed status and keeps any protected settlement hold in place until an administrator reviews and resolves the ticket.", "An administrator may approve a full refund, a partial refund, or release an eligible settlement after reviewing order records and the available evidence. Raising a ticket does not guarantee a particular outcome."] },
  { title: "Store fulfillment and delivery", paragraphs: ["The store prepares and fulfills its orders, including any optional delivery it arranges. BlipOut does not arrange or manage delivery; contact the store about its fulfillment options.", "For a store-arranged handoff supported by the app, give the 4-digit handoff code to the store only after receiving the order. A verified code starts the post-handoff issue window and protected settlement period configured by the service."] },
  { title: "Refund processing", paragraphs: ["Approved refunds are initiated through the original payment channel when available, or credited to the BlipOut wallet where permitted. Razorpay, banks, and payment networks control final posting times. Contact support with your ticket number if a refund is not reflected after the provider's stated processing window."] },
];

export function RefundCancellationPolicy() {
  return <LegalPage kind="Refund and Cancellation Policy" title="Refunds and cancellations" intro="This policy explains seller acceptance, protected settlement, issue reporting, and refund review for orders placed through BlipOut." sections={REFUND_SECTIONS} />;
}

export function GrievancePortal() {
  const [officer, setOfficer] = useState(null);
  const [ticketNumber, setTicketNumber] = useState("");
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.grievanceOfficer().then(setOfficer).catch(() => setOfficer({})); }, []);
  const lookup = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setTicket(null);
    try { setTicket(await api.lookupTicket(ticketNumber)); } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#F8FAFC] px-4 py-6 text-[#22252A] sm:px-6 sm:py-10">
      <article className="mx-auto max-w-4xl rounded-3xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-[0_16px_50px_rgba(34, 37, 42,0.06)] sm:p-9 lg:p-12">
        <Link to="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-[#4E5659] transition hover:text-slate-950"><ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to BlipOut</Link>
        <div className="mt-8 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#6D7578]"><ShieldCheck aria-hidden="true" className="h-4 w-4" /> BlipOut · Grievance Redressal · Version 1.0</div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">Grievance redressal</h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-[#4E5659]">For a grievance, contact the officer below. We aim to acknowledge every grievance within 48 hours.</p>
        <section className="mt-8 rounded-2xl border border-[#CFD6D4] p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-950">Grievance Officer</h2>
          <dl className="mt-3 grid gap-2 text-sm text-[#4E5659] sm:grid-cols-2">
            <div><dt className="font-semibold text-[#22252A]">Name</dt><dd>{officer?.name || "Contact details are being updated"}</dd></div>
            <div><dt className="font-semibold text-[#22252A]">Designation</dt><dd>{officer?.designation || "Grievance Officer"}</dd></div>
            <div><dt className="font-semibold text-[#22252A]">Email</dt><dd>{officer?.email || "Not configured"}</dd></div>
            <div><dt className="font-semibold text-[#22252A]">Phone</dt><dd>{officer?.phone || "Not configured"}</dd></div>
          </dl>
        </section>
        <section className="mt-5 rounded-2xl border border-[#CFD6D4] p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-950">Check a support ticket</h2>
          <form onSubmit={lookup} className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input required value={ticketNumber} onChange={(event) => setTicketNumber(event.target.value.toUpperCase())} placeholder="Enter ticket number" className="h-11 min-w-0 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm outline-none focus:border-slate-400" />
            <button disabled={busy} className="h-11 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] disabled:opacity-60">{busy ? "Checking…" : "Check status"}</button>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
          {ticket && <div className="mt-4 rounded-xl bg-[#E8ECEB] p-4 text-sm text-[#353B3E]"><p className="font-semibold">{ticket.ticket_number} · {ticket.status}</p><p className="mt-1">Opened {new Date(ticket.created_at).toLocaleString("en-IN")}{ticket.sla_deadline ? ` · response target ${new Date(ticket.sla_deadline).toLocaleString("en-IN")}` : ""}</p></div>}
        </section>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-[#CFD6D4] pt-6 text-sm font-semibold"><Link className="text-[#353B3E] underline underline-offset-4" to="/terms">Terms</Link><Link className="text-[#353B3E] underline underline-offset-4" to="/refunds">Refund policy</Link><Link className="text-[#353B3E] underline underline-offset-4" to="/privacy">Privacy policy</Link></div>
      </article>
    </main>
  );
}
