import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/app-config";

const sections = [
  {
    title: "Cancellation Window",
    body: "Orders may be cancelled before the store accepts or starts preparation where the app shows cancellation controls. After acceptance, cancellation depends on item type, preparation status, delivery assignment, and store confirmation.",
  },
  {
    title: "Refund Timeline",
    body: "Approved wallet refunds are usually credited immediately after review. Approved gateway refunds are initiated to the original payment method and may take 5-7 working days depending on the payment provider and bank.",
  },
  {
    title: "No-Refund Scenarios",
    body: "Refunds may be declined for delivered perishable goods, false disputes, wrong customer address, customer unavailability, misuse of offers, successful delivery proof, or issues caused outside BlipOut's reasonable control.",
  },
  {
    title: "Dispute Review",
    body: "When an order has proof photos, rider handoff records, store notes, or support messages, BlipOut reviews those records before approving refund, replacement, wallet credit, or closure.",
  },
];

export default function RefundPolicy() {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-[#f5f6fa] px-4 py-8 text-[#36314f] sm:py-12">
      <article className="mx-auto max-w-4xl rounded-lg border border-[#e7e5f2] bg-white p-5 shadow-[0_18px_50px_rgba(27,20,51,0.08)] sm:p-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-[#6f7291]">
          <Link to="/" className="hover:text-[#6c5ce7]">Home</Link>
          <span>/</span>
          <span className="font-semibold text-[#1e1633]">Refund Policy</span>
        </nav>
        <button
          className="min-h-12 rounded-full border border-[#dedbef] px-5 font-semibold text-[#1e1633] transition hover:border-[#6c5ce7] hover:text-[#6c5ce7]"
          onClick={() => navigate(-1)}
          type="button"
        >
          Back
        </button>

        <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#6c5ce7]">
          Effective 11 May 2026
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#1e1633] sm:text-5xl">
          Cancellation and Refund Policy
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-[#6f7291]">
          This policy explains when a BlipOut order can be cancelled, how refunds are reviewed, and how approved refunds are credited.
        </p>

        <div className="mt-8 grid gap-4">
          {sections.map((section) => (
            <section key={section.title} className="rounded-2xl border border-[#e7e5f2] bg-[#fbfbff] p-5">
              <h2 className="text-xl font-bold text-[#1e1633]">{section.title}</h2>
              <p className="mt-3 text-sm leading-7 text-[#5e627d]">{section.body}</p>
            </section>
          ))}
        </div>

        <p className="mt-8 rounded-2xl bg-[#f1eeff] p-5 text-sm font-semibold leading-7 text-[#322657]">
          For refund help, raise an in-app support request from the order details screen or contact contact@blipout.com with your order number.
        </p>
      </article>
    </main>
  );
}
