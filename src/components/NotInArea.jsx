import { useState } from "react";
import { Globe, Rocket } from "lucide-react";
import { createWaitlistEntry } from "@/lib/api";
import { useToast } from "@/components/toast-context";

export default function NotInArea({ location }) {
  const { showToast } = useToast();
  const [contact, setContact] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!contact.trim()) {
      showToast({ message: "Add your email or phone number first.", type: "error" });
      return;
    }

    try {
      setSubmitting(true);
      await createWaitlistEntry({
        contact: contact.trim(),
        location: location || {},
      });
      setSubmitted(true);
    } catch (error) {
      showToast({
        message: error.message || "We could not save your request right now.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-[32px] border border-[#6c5ce7]/10 bg-[linear-gradient(180deg,#ffffff_0%,#f5f6fa_100%)] p-6 text-center shadow-[0_20px_48px_rgba(30,22,51,0.08)]">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[24px] bg-[#f1eeff] text-[#6c5ce7]">
        {submitted ? <Rocket size={28} /> : <Globe size={28} />}
      </div>
      <h3 className="mt-5 text-2xl font-semibold tracking-[-0.04em] text-[#1e1633]">
        BlipOut hasn&apos;t reached your area... yet.
      </h3>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[#6f7291]">
        We&apos;re expanding fast. Drop your location and we&apos;ll notify you the day we go live near you.
      </p>

      {submitted ? (
        <p className="mt-5 rounded-2xl bg-[#f3f0ff] px-4 py-3 text-sm font-medium text-[#5b4bd6]">
          You&apos;re on the list! We&apos;ll ping you first.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mx-auto mt-6 max-w-md space-y-3">
          <input
            type="text"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            placeholder="Email or phone number"
            className="w-full rounded-2xl border border-[#1e1633]/10 bg-white px-4 py-3 text-sm focus:border-[#6c5ce7] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-[#6c5ce7] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#5b4bd6] disabled:opacity-60"
          >
            {submitting ? "Saving your request..." : "Notify Me When We're Here"}
          </button>
        </form>
      )}
    </div>
  );
}
