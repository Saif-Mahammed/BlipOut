import { useEffect, useState } from "react";
import { acceptDpdpNotice, getSessionProfile } from "@/lib/api";
import { STORAGE_KEYS, normalizeRole } from "@/lib/app-config";
import { useAuth, useUser } from "@/lib/auth-hooks";

const noticeItems = [
  "Name, phone, email, and saved addresses support account access and delivery.",
  "Location and order history help show nearby stores, order status, refunds, and support.",
  "Payment, wallet, dispute, review, and notification records are kept for safety and compliance.",
];

export default function DpdpNoticeGate() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [isVisible, setIsVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [role, setRole] = useState("customer");

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return undefined;
    let alive = true;
    const nextRole = normalizeRole(
      user?.role || user?.publicMetadata?.role || localStorage.getItem(STORAGE_KEYS.USER_ROLE),
    );
    setRole(nextRole);

    getSessionProfile(nextRole)
      .then((response) => {
        if (!alive) return;
        setIsVisible(!response?.data?.profile?.dpdp_notice_accepted_at);
      })
      .catch(() => {
        if (alive) setIsVisible(false);
      });

    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, user?.publicMetadata?.role, user?.role]);

  async function acceptNotice() {
    setIsSubmitting(true);
    try {
      await acceptDpdpNotice(role);
      setIsVisible(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-[180] flex items-end bg-[#131b2e]/55 px-3 pb-3 pt-16 backdrop-blur-sm sm:items-center sm:justify-center sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dpdp-notice-title"
        className="w-full max-w-xl rounded-[2rem] border border-white/70 bg-white p-5 text-[#131b2e] shadow-[0_32px_90px_rgba(30,22,51,0.28)] sm:p-7"
      >
        <p className="text-xs font-black uppercase tracking-[0.2em] text-[#4f46e5]">
          Data Processing Notice
        </p>
        <h2 id="dpdp-notice-title" className="mt-3 text-2xl font-black">
          How BlipOut uses your data
        </h2>
        <p className="mt-3 text-sm font-semibold leading-6 text-[#464555]">
          Under India&apos;s DPDP Act, we explain the data used to run your account and orders in plain language.
        </p>
        <div className="mt-5 grid gap-3">
          {noticeItems.map((item) => (
            <p key={item} className="rounded-2xl bg-[#f2f3ff] px-4 py-3 text-sm font-semibold leading-6 text-[#322657]">
              {item}
            </p>
          ))}
        </div>
        <button
          type="button"
          onClick={acceptNotice}
          disabled={isSubmitting}
          className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-[#4f46e5] px-5 text-sm font-black text-white shadow-[0_18px_38px_rgba(108,92,231,0.28)] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? "Saving..." : "I understand"}
        </button>
      </section>
    </div>
  );
}
