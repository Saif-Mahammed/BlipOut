import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { ROUTES, STORAGE_KEYS, USER_ROLES, normalizeRole } from "@/lib/app-config";
import { useAuth, useUser } from "@/lib/auth-hooks";

export default function DeleteAccount() {
  const navigate = useNavigate();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [reason, setReason] = useState("");
  const [emailConfirmation, setEmailConfirmation] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [scheduledDeletionAt, setScheduledDeletionAt] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const role = normalizeRole(
    user?.publicMetadata?.role ||
      user?.role ||
      localStorage.getItem(STORAGE_KEYS.USER_ROLE) ||
      USER_ROLES.CUSTOMER,
  );
  const signedInEmail = user?.email || user?.primaryEmailAddress?.emailAddress || "";

  const submitRequest = async () => {
    if (!confirmed) {
      setError("Please confirm that you understand deletion is reviewed by BlipOut support.");
      return;
    }
    if (signedInEmail && emailConfirmation.trim().toLowerCase() !== signedInEmail.toLowerCase()) {
      setError("Please type your email address to confirm this deletion request.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await apiRequest("/api/v1/support/account-deletion", {
        method: "POST",
        body: { reason },
        role,
      });
      const ticket = response.data;
      setScheduledDeletionAt(ticket.scheduled_deletion_at || ticket.deletion_cooling_off_until || null);
      setMessage(
        `Deletion request received. Your support ticket is ${ticket.ticket_number}. A 48-hour cooling-off window is active before deletion processing.`,
      );
    } catch (err) {
      setError(err.message || "Could not submit the deletion request. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const cancelRequest = async () => {
    setCancelLoading(true);
    setError("");
    try {
      await apiRequest("/api/v1/support/account-deletion/cancel", {
        method: "POST",
        role,
      });
      setScheduledDeletionAt(null);
      setMessage("Deletion request cancelled. Your account remains active.");
    } catch (err) {
      setError(err.message || "Could not cancel the deletion request right now.");
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#faf8ff] px-4 py-6 text-[#36314f] sm:py-10">
      <section className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1fr_0.9fr]">
        <article className="rounded-lg border border-[#e7e5f2] bg-white p-5 shadow-[0_18px_50px_rgba(27,20,51,0.08)] sm:p-8">
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-[#464555]">
            <Link to="/" className="hover:text-[#4f46e5]">Home</Link>
            <span>/</span>
            <span className="font-semibold text-[#131b2e]">Delete Account</span>
          </nav>
          <button
            className="min-h-12 rounded-full border border-[#dedbef] px-5 font-semibold text-[#131b2e] transition hover:border-[#4f46e5] hover:text-[#4f46e5]"
            onClick={() => navigate(-1)}
            type="button"
          >
            Back
          </button>

          <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#4f46e5]">
            Account deletion
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#131b2e] sm:text-5xl">
            Request deletion of your BlipOut account
          </h1>
          <p className="mt-4 text-base leading-8 text-[#464555]">
            You can request deletion of your BlipOut account and personal data
            from this page. BlipOut support will verify the account owner and
            process the request according to payment, dispute, tax, safety, and
            legal retention requirements.
          </p>

          <div className="mt-7 grid gap-3">
            {[
              "We remove or anonymize personal data that is no longer required.",
              "Some order, payment reference, support, dispute, fraud-prevention, tax, or legal records may be retained where required.",
              "Active wallet, refund, delivery, or dispute matters may need to be resolved before final deletion.",
            ].map((item) => (
              <div
                className="flex gap-3 rounded-lg border border-[#131b2e]/8 bg-[#ffffff] p-4 text-sm leading-6 text-[#4c4863]"
                key={item}
              >
                <ShieldCheck className="mt-0.5 shrink-0 text-[#4f46e5]" size={18} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </article>

        <aside className="rounded-lg border border-[#e7e5f2] bg-white p-5 shadow-[0_18px_50px_rgba(27,20,51,0.08)] sm:p-8">
          {!isLoaded ? (
            <div className="rounded-lg bg-[#ffffff] p-5 text-sm font-semibold text-[#464555]">
              Checking your session...
            </div>
          ) : isSignedIn ? (
            <div>
              <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                <Trash2 size={22} />
              </div>
              <h2 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-[#131b2e]">
                Submit deletion request
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#464555]">
                Signed in as {signedInEmail || "your BlipOut account"}.
              </p>

              <label className="mt-5 block">
                <span className="text-sm font-semibold text-[#464555]">
                  Optional note for support
                </span>
                <textarea
                  className="mt-2 min-h-28 w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm leading-6 focus:border-[#4f46e5] focus:outline-none"
                  maxLength={500}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Tell us anything support should know before processing deletion."
                  value={reason}
                />
              </label>

              <label className="mt-4 block">
                <span className="text-sm font-semibold text-[#464555]">
                  Type your email to confirm
                </span>
                <input
                  className="mt-2 h-12 w-full rounded-2xl border border-[#131b2e]/10 px-4 text-sm focus:border-[#4f46e5] focus:outline-none"
                  onChange={(event) => setEmailConfirmation(event.target.value)}
                  placeholder={signedInEmail || "you@blipout.com"}
                  type="email"
                  value={emailConfirmation}
                />
              </label>

              <label className="mt-4 flex items-start gap-3 rounded-2xl border border-[#f5b4b4] bg-[#fff7f7] px-4 py-3 text-sm leading-6 text-[#6f3f4a]">
                <input
                  checked={confirmed}
                  className="mt-1 h-4 w-4 rounded border-[#f0a3a3] text-[#4f46e5] focus:ring-[#4f46e5]"
                  onChange={(event) => setConfirmed(event.target.checked)}
                  type="checkbox"
                />
                <span>
                  I understand this creates an account deletion request and that
                  BlipOut may retain records required for legal, payment, safety,
                  tax, dispute, or fraud-prevention reasons.
                </span>
              </label>

              {error ? (
                <div className="mt-4 flex gap-2 rounded-xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm text-[#dc2626]">
                  <AlertTriangle className="mt-0.5 shrink-0" size={16} />
                  <span>{error}</span>
                </div>
              ) : null}

              {message ? (
                <div className="mt-4 rounded-xl border border-[#9be7c2] bg-[#f0fff7] px-4 py-3 text-sm text-[#127447]">
                  <div className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 shrink-0" size={16} />
                    <span>{message}</span>
                  </div>
                  {scheduledDeletionAt ? (
                    <div className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-[#14532d]">
                      <p className="font-semibold">
                        Scheduled after {new Date(scheduledDeletionAt).toLocaleString("en-IN")}
                      </p>
                      <button
                        className="mt-3 min-h-11 w-full rounded-xl border border-[#127447]/20 bg-white px-4 font-bold text-[#127447] disabled:opacity-60"
                        disabled={cancelLoading}
                        onClick={cancelRequest}
                        type="button"
                      >
                        {cancelLoading ? "Cancelling..." : "Cancel deletion request"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <button
                className="mt-5 min-h-12 w-full rounded-2xl bg-[#131b2e] px-5 font-bold text-white transition hover:bg-[#283044] disabled:cursor-not-allowed disabled:opacity-55"
                disabled={loading || !confirmed || (signedInEmail && emailConfirmation.trim().toLowerCase() !== signedInEmail.toLowerCase())}
                onClick={submitRequest}
                type="button"
              >
                {loading ? "Submitting..." : "Request account deletion"}
              </button>
            </div>
          ) : (
            <div>
              <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                <ShieldCheck size={22} />
              </div>
              <h2 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-[#131b2e]">
                Sign in first
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#464555]">
                To protect your account, deletion requests must be submitted
                from the signed-in BlipOut account. You can also email
                contact@blipout.com from the email or phone linked to your
                account.
              </p>
              <div className="mt-5 grid gap-3">
                <Link
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-[#4f46e5] px-5 font-bold text-white"
                  to={ROUTES.LOGIN_CUSTOMER}
                >
                  Sign in to request deletion
                </Link>
                <a
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-[#dedbef] px-5 font-bold text-[#131b2e]"
                  href="mailto:contact@blipout.com?subject=BlipOut%20account%20deletion%20request"
                >
                  Email contact@blipout.com
                </a>
              </div>
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
