import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  LifeBuoy,
  Check,
  FileText,
  LogOut,
  MapPin,
  Package,
  RadioTower,
  Save,
  Shield,
  Store,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { inr } from "@/lib/normalize";
import { api, errorMessage } from "@/lib/api";
import { Monogram, Btn } from "@/components/Primitives";

const ROLE_LABELS = {
  customer: "Customer",
  store_owner: "Store Owner",
  thela_vendor: "Thela Seller",
  admin: "Admin",
};

export default function Account() {
  const { isAuthed, loading, user, role, signOut, updateUser } = useAuth();
  const { wallet, location, setLocationOpen } = useShop();
  const nav = useNavigate();

  const [fullName, setFullName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState("");

  useEffect(() => {
    setFullName(user?.name || "");
    setEmail(user?.email || "");
  }, [user?.name, user?.email]);

  if (!loading && !isAuthed) return <Navigate to="/login" replace />;

  const name = user?.name || user?.phone || user?.mobile || "";
  const profileDirty = fullName.trim() !== (user?.name || "").trim() || email.trim() !== (user?.email || "").trim();

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!fullName.trim() || savingProfile) return;
    setSavingProfile(true);
    try {
      await api.updateProfile({
        name: fullName.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      updateUser({ name: fullName.trim(), fullName: fullName.trim(), ...(email.trim() ? { email: email.trim() } : {}) });
      toast.success("Account settings saved.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  };

  const deleteAccount = async () => {
    if (deletionConfirmation !== "DELETE" || deleting) return;
    setDeleting(true);
    setDeletionError("");
    try {
      const deletion = await api.deleteAccount();
      localStorage.clear();
      signOut();
      toast.success(deletion?.followUpRequired
        ? `Your account was permanently disabled. Customer care will follow up about your remaining balance (ticket ${deletion.ticketNumber}).`
        : "Your account and all personal data were permanently deleted.");
      nav("/", { replace: true });
    } catch (error) {
      setDeletionError(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:pb-16">
      {/* Header Card */}
      <div data-testid="account-card" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex min-w-0 items-center gap-4">
          <Monogram name={name || "B"} className="h-14 w-14 shrink-0 rounded-2xl" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold tracking-tight text-slate-900">{user?.name || "Your account"}</p>
            <p className="truncate text-sm text-slate-500">{user?.phone || user?.mobile || user?.email || ""}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
          <Check className="h-3.5 w-3.5" />
          {ROLE_LABELS[role] || "Customer"} (Locked)
        </span>
      </div>

      {/* Edit Profile Details */}
      <form onSubmit={saveProfile} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <User className="h-4 w-4 text-violet-600" />
          Profile details
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Full name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Email address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Btn type="submit" disabled={!profileDirty || !fullName.trim() || savingProfile} className="h-10 px-4">
            <Save className="h-4 w-4" />
            {savingProfile ? "Saving…" : "Save changes"}
          </Btn>
        </div>
      </form>

      {/* Quick Actions */}
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-card">
        {role === "customer" && (
          <>
            <button data-testid="account-location" onClick={() => setLocationOpen(true)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
              <MapPin className="h-4 w-4 text-violet-600" />
              <div className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">Saved area</span>
                <span className="block truncate text-xs text-slate-500">{location?.label || "Tap to set your neighborhood"}</span>
              </div>
              <span className="text-xs font-semibold text-violet-700">Change</span>
            </button>
            <button data-testid="account-wallet" onClick={() => nav("/account/wallet")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
              <Wallet className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">BlipOut Wallet</span>
              <span className="text-sm font-semibold tabular-nums text-slate-900">{wallet === null ? "—" : inr(wallet)}</span>
            </button>
            <button data-testid="account-orders" onClick={() => nav("/orders")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
              <Package className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">Orders &amp; Reservations</span>
            </button>
            <button data-testid="account-support" onClick={() => nav("/account/support")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
              <LifeBuoy className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">Help &amp; support</span>
            </button>
          </>
        )}
        {role === "thela_vendor" && (
          <button onClick={() => nav("/thela")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
            <RadioTower className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">Thela Workspace</span>
          </button>
        )}
        {role === "store_owner" && (
          <button data-testid="account-store-console" onClick={() => nav("/store")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
            <Store className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">Store Console</span>
          </button>
        )}
        {["store_owner", "thela_vendor"].includes(role) && (
          <button data-testid="account-support-seller" onClick={() => nav("/account/support")} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
            <LifeBuoy className="h-4 w-4 text-violet-600" /><span className="flex-1 text-sm font-medium text-slate-900">Help &amp; support</span>
          </button>
        )}
        <Link to="/terms" className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
          <FileText className="h-4 w-4 text-slate-400" /><span className="flex-1 text-sm font-medium text-slate-700">Terms &amp; Conditions</span>
        </Link>
        <Link to="/privacy" className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50">
          <Shield className="h-4 w-4 text-slate-400" /><span className="flex-1 text-sm font-medium text-slate-700">Privacy Policy</span>
        </Link>
      </div>

      <Btn data-testid="account-signout" variant="secondary" onClick={() => { signOut(); nav("/"); }} className="w-full">
        <LogOut className="h-4 w-4" />Sign out
      </Btn>

      {/* Permanent Account Deletion */}
      <section className="rounded-2xl border border-rose-200 bg-white p-5 shadow-card">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><Trash2 className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Delete account permanently</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              This immediately disables sign-in, wipes your profile, saved addresses, cart, and hides/deactivates all store or Thela listings.
            </p>
            <button type="button" onClick={() => { setDeletionOpen(true); setDeletionError(""); }} className="mt-3 min-h-10 rounded-xl border border-rose-300 px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50">
              Delete account
            </button>
          </div>
        </div>
      </section>

      {deletionOpen && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setDeletionOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h2 id="delete-account-title" className="text-lg font-semibold text-slate-900">Delete your BlipOut account now?</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Your access stops immediately and all personal data, saved addresses, carts, and listings are cleared. Any remaining wallet balance is flagged for customer care resolution.
                </p>
              </div>
            </div>
            <label className="mt-5 block text-sm font-medium text-slate-700" htmlFor="delete-account-confirmation">Type DELETE to confirm</label>
            <input id="delete-account-confirmation" autoComplete="off" value={deletionConfirmation} onChange={(event) => setDeletionConfirmation(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
            {deletionError && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{deletionError}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={deleting} onClick={() => setDeletionOpen(false)} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Keep account</button>
              <button type="button" disabled={deleting || deletionConfirmation !== "DELETE"} onClick={deleteAccount} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{deleting ? "Deleting…" : "Delete account now"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
