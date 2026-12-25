import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { api, errorMessage, TOKEN_KEY } from "@/lib/api";

export const LEGAL_ACCEPTANCE_VERSION = "2026-11-30";
export const LEGAL_ACCEPTANCE_KEY = "blipout_legal_acceptance";

function storedRole() {
  try {
    const role = JSON.parse(localStorage.getItem("blipout_profile") || "{}").role;
    if (role === "shop") return "store_owner";
    if (role === "thela") return "thela_vendor";
    return ["customer", "store_owner", "thela_vendor", "admin"].includes(role) ? role : "customer";
  } catch {
    return "customer";
  }
}

export default function LegalConsentGate({ children }) {
  const [accepted, setAccepted] = useState(() => (
    localStorage.getItem(LEGAL_ACCEPTANCE_KEY) === LEGAL_ACCEPTANCE_VERSION
  ));
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const accept = async () => {
    if (!checked || busy) return;
    setBusy(true);
    setError("");
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) {
        await api.acceptTnc({ role: storedRole(), version: LEGAL_ACCEPTANCE_VERSION }, token);
      }
      localStorage.setItem(LEGAL_ACCEPTANCE_KEY, LEGAL_ACCEPTANCE_VERSION);
      setAccepted(true);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  if (accepted) return children;

  return (
    <main className="grid min-h-screen place-items-center bg-[#F8FAFC] px-4 py-8 text-[#22252A]">
      <section aria-labelledby="consent-title" className="w-full max-w-lg rounded-3xl border border-[#CFD6D4] bg-[#F7F8F7] p-6 shadow-[0_20px_60px_rgba(34, 37, 42,0.09)] sm:p-9">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#DDE3E1] text-[#22252A]">
          <ShieldCheck aria-hidden="true" className="h-6 w-6" />
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#6D7578]">Before you get started</p>
        <h1 id="consent-title" className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Please review our terms</h1>
        <p className="mt-3 text-sm leading-6 text-[#4E5659]">
          You need to accept the Terms and Conditions and Privacy Policy before using BlipOut. You can open each document, then return here to confirm.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link to="/terms" className="flex min-h-12 items-center justify-between rounded-xl border border-[#CFD6D4] px-4 text-sm font-semibold text-[#22252A] transition hover:border-slate-400 hover:bg-[#E8ECEB]">
            Terms and Conditions <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
          <Link to="/privacy" className="flex min-h-12 items-center justify-between rounded-xl border border-[#CFD6D4] px-4 text-sm font-semibold text-[#22252A] transition hover:border-slate-400 hover:bg-[#E8ECEB]">
            Privacy Policy <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-4 text-sm leading-6 text-[#353B3E]">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-slate-900"
          />
          <span>I have read and accept the Terms and Conditions and Privacy Policy.</span>
        </label>

        {error ? <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}

        <button
          type="button"
          onClick={accept}
          disabled={!checked || busy}
          className="mt-5 min-h-12 w-full rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? "Saving your acceptance…" : "Accept and continue"}
        </button>
        <p className="mt-4 text-center text-xs leading-5 text-[#6D7578]">Acceptance is saved for this policy version. Signed-in acceptance is also recorded on your account.</p>
      </section>
    </main>
  );
}
