import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/app-config";

const sections = [
  {
    title: "Cancellation Window",
    body: "Orders may be cancelled before the store accepts or starts preparation where the app shows cancellation controls. After acceptance, cancellation depends on item type, preparation status, and store confirmation.",
  },
  {
    title: "Refund Timeline",
    body: "Approved wallet refunds are usually credited immediately after review. Approved gateway refunds are initiated to the original payment method and may take 5-7 working days depending on the payment provider and bank.",
  },
  {
    title: "Non-Refundable Platform Convenience Fee",
    body: "Unless required by law, the platform convenience fee is not returned during cancellation, return, or dispute refunds. Approved refunds return the eligible product amount, applicable GST, and other refundable platform order charges. Store-arranged delivery charges are handled directly with the store.",
  },
  {
    title: "No-Refund Scenarios",
    body: "Refunds may be declined for fulfilled perishable goods, false disputes, misuse of offers, or issues caused outside BlipOut's reasonable control. Questions about store-arranged delivery must be raised with the store.",
  },
  {
    title: "Dispute Review",
    body: "When an order has store notes, customer messages, or support records, BlipOut reviews those records before approving a platform refund, wallet credit, or case closure. BlipOut does not verify delivery completion.",
  },
];

export default function RefundPolicy() {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-[#faf8ff] px-4 py-8 text-[#36314f] sm:py-12">
      <article className="mx-auto max-w-4xl rounded-lg border border-[#e7e5f2] bg-white p-5 shadow-[0_18px_50px_rgba(27,20,51,0.08)] sm:p-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-[#464555]">
          <Link to="/" className="hover:text-[#4f46e5]">Home</Link>
          <span>/</span>
          <span className="font-semibold text-[#131b2e]">Refund Policy</span>
        </nav>
        <button
          className="min-h-12 rounded-full border border-[#dedbef] px-5 font-semibold text-[#131b2e] transition hover:border-[#4f46e5] hover:text-[#4f46e5]"
          onClick={() => navigate(-1)}
          type="button"
        >
          Back
        </button>

        <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#4f46e5]">
          Effective 11 May 2026
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#131b2e] sm:text-5xl">
          Cancellation and Refund Policy
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-[#464555]">
          This policy explains when a BlipOut order can be cancelled, how refunds are reviewed, and how approved refunds are credited.
        </p>

        <div className="mt-8 grid gap-4">
          {sections.map((section) => (
            <section key={section.title} className="rounded-2xl border border-[#e7e5f2] bg-[#ffffff] p-5">
              <h2 className="text-xl font-bold text-[#131b2e]">{section.title}</h2>
              <p className="mt-3 text-sm leading-7 text-[#464555]">{section.body}</p>
            </section>
          ))}
        </div>

        <p className="mt-8 rounded-2xl bg-[#e2e7ff] p-5 text-sm font-semibold leading-7 text-[#322657]">
          For refund help, raise an in-app support request from the order details screen or contact contact@blipout.com with your order number.
        </p>
      </article>
    </main>
  );
}
