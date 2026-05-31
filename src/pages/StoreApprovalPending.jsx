import { motion } from "framer-motion";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";

const MotionDiv = motion.div;
import { Clock, Mail, RefreshCcw, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { ROUTES } from "@/lib/app-config";

const SUPPORT_EMAIL = "contact@blipout.com";

export default function StoreApprovalPending({ store, onRefresh, refreshing = false }) {
  const { tx } = useAutoTranslate();

  const isRejected = store?.onboarding_status === "rejected";

  return (
    <div className="flex min-h-screen flex-col bg-[#faf8ff]">
      {/* Header */}
      <header className="border-b border-[#131b2e]/6 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <BlipOutWordmark />
          <Link
            to={ROUTES.HOME}
            className="rounded-full border border-[#131b2e]/10 bg-white px-4 py-2 text-sm font-bold text-[#464555] transition hover:text-[#4f46e5]"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <MotionDiv
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          {/* Status icon */}
          <div className={`mx-auto flex size-16 items-center justify-center rounded-2xl ${isRejected ? "bg-red-50" : "bg-[#eeeaff]"}`}>
            {isRejected
              ? <XCircle size={32} className="text-red-500" />
              : <Clock size={32} className="text-[#4f46e5]" />
            }
          </div>

          {/* Copy */}
          <div className="mt-6 text-center">
            <span className={`inline-block rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest ${isRejected ? "bg-red-50 text-red-600" : "bg-[#eeeaff] text-[#4f46e5]"}`}>
              {isRejected ? "Not approved" : "Under review"}
            </span>
            <h1 className="mt-4 text-2xl font-black text-[#131b2e]" style={{ fontFamily: "var(--font-display)" }}>
              {isRejected
                ? "Your store was not approved"
                : "Your store is under review"
              }
            </h1>
            <p className="mt-3 text-sm font-medium leading-7 text-[#464555]">
              {isRejected
                ? "BlipOut reviewed your application and could not approve it at this time. Please reach out to support for more information or to re-apply."
                : "The BlipOut team is reviewing your store details. You'll be able to manage orders and products once approved. This usually takes 1–2 business days."
              }
            </p>
          </div>

          {/* Store info */}
          {store?.business_name && (
            <div className="mt-6 rounded-2xl border border-[#131b2e]/6 bg-white p-4 shadow-sm">
              <p className="text-xs font-black uppercase tracking-widest text-[#464555]">{tx("Your submission")}</p>
              <p className="mt-2 text-base font-black text-[#131b2e]">{store.business_name}</p>
              {(store.city || store.locality_name) && (
                <p className="mt-1 text-sm text-[#464555]">{[store.locality_name, store.city].filter(Boolean).join(", ")}</p>
              )}
              <div className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${isRejected ? "bg-red-50 text-red-600" : "bg-[#eeeaff] text-[#4f46e5]"}`}>
                <span className={`size-1.5 rounded-full ${isRejected ? "bg-red-500" : "bg-[#4f46e5] animate-pulse"}`} />
                {isRejected ? "Rejected" : "Pending approval"}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="mt-6 flex flex-col gap-3">
            {!isRejected && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#4f46e5] px-6 text-sm font-black text-white shadow-[0_8px_20px_rgba(79,70,229,0.28)] transition hover:bg-[#3d35c7] disabled:opacity-60"
              >
                <RefreshCcw size={15} className={refreshing ? "animate-spin" : ""} />
                {refreshing ? "Checking…" : "Check approval status"}
              </button>
            )}
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Store ${isRejected ? "rejection" : "approval"} — ${store?.business_name || ""}`)}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#131b2e]/10 bg-white px-6 text-sm font-bold text-[#131b2e] transition hover:border-[#4f46e5]/40 hover:text-[#4f46e5]"
            >
              <Mail size={15} />
              Contact BlipOut support
            </a>
          </div>

          <p className="mt-6 text-center text-xs text-[#464555]">
            Questions? Email us at{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-[#4f46e5]">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </MotionDiv>
      </main>
    </div>
  );
}
