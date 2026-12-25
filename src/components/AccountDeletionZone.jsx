import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, errorMessage } from "@/lib/api";

export default function AccountDeletionZone({ accountLabel = "BlipOut account" }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const removeAccount = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api.deleteAccount();
      if (result?.deleted !== true) throw new Error("BlipOut did not confirm deletion. Your account is still active.");
      signOut();
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(requestError.response ? errorMessage(requestError) : requestError.message || "Could not delete this account. Please try again.");
      setBusy(false);
    }
  };

  return (
    <>
      <section data-testid="account-deletion-zone" className="mt-8 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F7F8F7] text-rose-700"><Trash2 className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <h2 className="font-semibold text-[#22252A]">Delete {accountLabel}</h2>
              <p className="mt-1 max-w-xl text-sm leading-6 text-[#4E5659]">Deletion immediately disables sign-in and hides your listing. Required order, payment, tax, dispute, and support records are retained; any wallet balance is preserved for customer care.</p>
            </div>
          </div>
          <button type="button" onClick={() => { setConfirmation(""); setError(""); setOpen(true); }} className="min-h-11 shrink-0 rounded-xl border border-rose-300 bg-[#F7F8F7] px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">
            Delete account
          </button>
        </div>
      </section>
      {open && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-seller-account-title" className="w-full max-w-md rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              <div>
                <h2 id="delete-seller-account-title" className="text-lg font-semibold text-[#22252A]">Delete your {accountLabel} now?</h2>
                <p className="mt-2 text-sm leading-6 text-[#4E5659]">This cannot be undone. Your profile is anonymized immediately. Financial and legal records required for reconciliation or compliance remain.</p>
              </div>
            </div>
            <label className="mt-5 block text-sm font-medium text-[#353B3E]" htmlFor="delete-seller-account-confirmation">Type DELETE to confirm</label>
            <input id="delete-seller-account-confirmation" autoComplete="off" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#BCC5C2] px-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
            {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-11 rounded-xl border border-[#BCC5C2] px-4 text-sm font-semibold text-[#353B3E] disabled:opacity-50">Keep account</button>
              <button type="button" disabled={busy || confirmation !== "DELETE"} onClick={removeAccount} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-[#F7F8F7] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Deleting…" : "Delete account now"}</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
