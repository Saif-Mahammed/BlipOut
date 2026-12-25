import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  LifeBuoy,
  Check,
  Copy,
  FileText,
  Globe,
  LogOut,
  MapPin,
  Music2,
  Package,
  Phone,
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
import PasswordSettingsCard from "@/components/PasswordSettingsCard";
import { inr, pickUser } from "@/lib/normalize";
import { api, errorMessage } from "@/lib/api";
import { ARIA_CALL_FORMATTED, SUPPORTED_LANGUAGES, getSavedLanguage, setSavedLanguage, subscribeLanguage } from "@/lib/languages";
import {
  RINGTONE_OPTIONS,
  clearCustomRingtone,
  getCustomRingtoneName,
  getSelectedRingtone,
  openBlipOutDialer,
  playOpenAiVoice,
  previewRingtone,
  saveCustomRingtone,
} from "@/lib/voiceCall";
import WalletWithdrawPanel from "@/components/WalletWithdrawPanel";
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
  const [myCallNumber, setMyCallNumber] = useState("");
  const [copiedNum, setCopiedNum] = useState(false);
  const [appLang, setAppLang] = useState(() => getSavedLanguage("en"));
  const [ringtoneId, setRingtoneId] = useState(() => getSelectedRingtone());
  const [customSongName, setCustomSongName] = useState(() => getCustomRingtoneName());

  useEffect(() => subscribeLanguage((next) => setAppLang(next)), []);
  useEffect(() => {
    if (!isAuthed) return;
    api.myCallInfo().then((info) => setMyCallNumber(info?.formatted || "")).catch(() => null);
  }, [isAuthed]);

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
  const isPlaceholderName = !user?.name || user.name === "BlipOut User" || /^User #[0-9A-F]{4}$/i.test(user.name);
  const profileDirty = fullName.trim() !== (user?.name || "").trim() || email.trim() !== (user?.email || "").trim();

  const saveProfile = async (event) => {
    event.preventDefault();
    const cleanName = fullName.trim();
    if (cleanName.length < 2 || savingProfile) {
      if (cleanName.length < 2) toast.error("Please enter at least 2 characters for your name.");
      return;
    }
    setSavingProfile(true);
    try {
      const saved = await api.updateProfile({
        fullName: cleanName,
        name: cleanName,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      const session = await api.session().catch(() => null);
      const nextUser = pickUser(session) || pickUser(saved) || {};
      updateUser({ ...nextUser, name: cleanName, fullName: cleanName, full_name: cleanName, ...(email.trim() ? { email: email.trim() } : {}) });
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
      ["blipout_token", "blipout_profile", "blipout_cart", "blipout_favs", "blipout_notes", "blipout_chat_session", "blipout_chat_history"].forEach((k) => localStorage.removeItem(k));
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
    <div data-testid="page-account" className="mx-auto max-w-2xl space-y-5 px-4 pb-36 pt-5 sm:px-6 sm:pt-8 lg:pb-16">
      {/* Header Card */}
      <div data-testid="account-card" className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CFD6D4] pb-5">
        <div className="flex min-w-0 items-center gap-4">
          <Monogram name={name || "B"} className="h-14 w-14 shrink-0 rounded-2xl bg-[#DDE3E1] text-[#4E5659]" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl text-[#22252A]">{user?.name || "Your account"}</h1>
            <p className="truncate text-sm text-[#6D7578]">{user?.phone || user?.mobile || user?.email || ""}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FDF3DC] px-3 py-1 text-xs font-semibold text-[#E59500]">
          <Check className="h-3.5 w-3.5" />
          {ROLE_LABELS[role] || "Customer"}
        </span>
      </div>

      {/* BlipOut Phone Number & Language Settings */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4E5659]">
            <Phone className="h-3.5 w-3.5" /> Your BlipOut Number
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#22252A]">
            {myCallNumber || "Assigning…"}
          </p>
          <p className="mt-1 text-xs text-[#6D7578]">
            {role === "store_owner"
              ? "Your fixed BlipOut store number receives order calls automatically. Customer phone numbers stay private."
              : <>Anyone can dial this in BlipOut for voice calls (video enabled for live Street Carts &amp; Delivery). Call Aria anytime at <span className="font-mono font-semibold text-[#22252A]">{ARIA_CALL_FORMATTED}</span>.</>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn
              variant="secondary"
              className="h-9 px-3 text-xs"
              disabled={!myCallNumber}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(myCallNumber);
                  setCopiedNum(true);
                  toast.success("BlipOut number copied!");
                  window.setTimeout(() => setCopiedNum(false), 1800);
                } catch {
                  toast.info(`Your number: ${myCallNumber}`);
                }
              }}
            >
              {copiedNum ? <Check className="h-3.5 w-3.5 text-[#2E7D4F]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedNum ? "Copied" : "Copy"}
            </Btn>
            <Btn className="h-9 bg-[#2E7D4F] px-3 text-xs text-[#F7F8F7] hover:bg-emerald-700" onClick={() => openBlipOutDialer()}>
              <Phone className="h-3.5 w-3.5" /> Open Dialer
            </Btn>
          </div>
        </div>

        <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4E5659]">
            <Globe className="h-3.5 w-3.5" /> Voice &amp; AI Language
          </div>
          <p className="mt-1 text-xs text-[#6D7578]">
            Choose one of the 7 supported languages. Aria stays strictly in your chosen language until you switch.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SUPPORTED_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => { setSavedLanguage(l.code); toast.success(`Language set to ${l.label}`); }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${appLang === l.code ? "bg-[#E59500] text-[#22252A]" : "border border-[#CFD6D4] bg-[#E8ECEB] text-[#3D4449] hover:bg-[#FDF3DC]"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <div className="mt-4 border-t border-[#CFD6D4] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4E5659]">
                <Music2 className="h-3.5 w-3.5" /> Aria Voice
              </div>
              <button
                type="button"
                onClick={() => {
                  const sampleText = appLang === "te"
                    ? "నమస్కారం! నేను ఆరియా, మీకు ఎలా సహాయం చేయగలను?"
                    : appLang === "hi"
                      ? "नमस्ते! मैं आर्या हूँ, मैं आपकी क्या मदद कर सकती हूँ?"
                      : appLang === "ur"
                        ? "السلام علیکم! میں آریا ہوں، میں آپ کی کیا مدد کر سکتی ہوں؟"
                        : appLang === "ta"
                          ? "வணக்கம்! நான் ஆரியா, நான் உங்களுக்கு எப்படி உதவ முடியும்?"
                          : appLang === "kn"
                            ? "ನಮಸ್ಕಾರ! ನಾನು ಆರಿಯಾ, ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?"
                            : appLang === "ml"
                              ? "നമസ്കാരം! ഞാൻ ആരിയയാണ്, എനിക്ക് എങ്ങനെ സഹായിക്കാം?"
                              : "Hi! I am Aria from BlipOut. How can I help you today?";
                  playOpenAiVoice(sampleText, { lang: appLang });
                }}
                className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 py-1.5 text-xs font-semibold text-[#3D4449] transition-colors hover:border-[#E59500]/40 hover:bg-[#FDF3DC] hover:text-[#E59500]"
              >
                Preview Aria Voice
              </button>
            </div>
          </div>
          <div className="mt-4 border-t border-[#CFD6D4] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4E5659]">
                <Music2 className="h-3.5 w-3.5 text-indigo-600" /> Call Ringtone
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {RINGTONE_OPTIONS.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => {
                    setRingtoneId(rt.id);
                    previewRingtone(rt.id);
                    toast.success(`Ringtone set to ${rt.label}`);
                  }}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${ringtoneId === rt.id ? "border-emerald-600 bg-[#2E7D4F] text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#E8ECEB] text-[#353B3E] hover:border-indigo-300 hover:bg-indigo-50/40"}`}
                >
                  <span className="truncate">{rt.label}</span>
                  <span className="ml-1 text-[10px] opacity-80">▶</span>
                </button>
              ))}
              {customSongName && (
                <button
                  type="button"
                  onClick={() => {
                    setRingtoneId("custom");
                    previewRingtone("custom");
                    toast.success(`Ringtone set to ${customSongName}`);
                  }}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${ringtoneId === "custom" ? "border-emerald-600 bg-[#2E7D4F] text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#E8ECEB] text-[#353B3E] hover:border-indigo-300"}`}
                >
                  <span className="truncate">{customSongName}</span>
                  <span className="ml-1 text-[10px] opacity-80">▶</span>
                </button>
              )}
              <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-indigo-50/60 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70">
                + Upload Song
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      const name = await saveCustomRingtone(file);
                      setCustomSongName(name);
                      setRingtoneId("custom");
                      previewRingtone("custom");
                      toast.success(`Custom ringtone saved: ${name}`);
                    } catch (err) {
                      toast.error(err?.message || "Could not load audio file.");
                    }
                  }}
                />
              </label>
              {customSongName && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearCustomRingtone();
                    setCustomSongName("");
                    setRingtoneId("midnight_blue");
                    toast.success("Custom ringtone removed");
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                >
                  Remove song
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {["store_owner", "thela_vendor", "local_mobility_provider"].includes(role) && (
        <WalletWithdrawPanel title="Earnings Wallet & Bank Withdrawals" />
      )}

      {isPlaceholderName && (
        <div className="rounded-2xl border border-[#F0CE86] bg-[#FDF3DC]/90 px-4 py-3 text-sm text-[#573700]">
          <p className="font-semibold">Update your display name</p>
          <p className="mt-0.5 text-xs text-[#7A4E00]">Add your real name below so stores, delivery partners, and neighbours see it instead of a placeholder.</p>
        </div>
      )}

      {/* Edit Profile Details */}
      <form onSubmit={saveProfile} className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#22252A]">
          <User className="h-4 w-4 text-[#4E5659]" />
          Profile details
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6D7578]">Full name</span>
            <input
              data-testid="profile-name-input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="h-11 w-full rounded-xl border border-[#BCC5C2] bg-[#E8ECEB]/60 px-3.5 text-base text-[#22252A] outline-none focus:border-[#E59500] focus:bg-[#F7F8F7] focus:ring-2 focus:ring-[#E59500]/20 sm:text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6D7578]">Email address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 w-full rounded-xl border border-[#BCC5C2] bg-[#E8ECEB]/60 px-3.5 text-base text-[#22252A] outline-none focus:border-[#E59500] focus:bg-[#F7F8F7] focus:ring-2 focus:ring-[#E59500]/20 sm:text-sm"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Btn data-testid="save-profile-btn" type="submit" disabled={!profileDirty || fullName.trim().length < 2 || savingProfile} className="h-11 w-full px-5 sm:w-auto">
            <Save className="h-4 w-4" />
            {savingProfile ? "Saving…" : "Save changes"}
          </Btn>
        </div>
      </form>

      {/* Password Settings (Set / Change / Reset) — visible for all roles */}
      <PasswordSettingsCard user={user} />

      {/* Quick Actions */}
      <div className="divide-y divide-slate-100 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        {role === "customer" && (
          <>
            <button type="button" data-testid="account-location" onClick={() => setLocationOpen(true)} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
              <MapPin className="h-4 w-4 shrink-0 text-[#4E5659]" />
              <div className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-[#22252A]">Saved area</span>
                <span className="block truncate text-xs text-[#6D7578]">{location?.label || "Tap to set your neighborhood"}</span>
              </div>
              <span className="text-xs font-semibold text-[#4E5659]">Change</span>
            </button>
            <button type="button" data-testid="account-wallet" onClick={() => nav("/account/wallet")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
              <Wallet className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">BlipOut Wallet</span>
              <span className="text-sm font-semibold tabular-nums text-[#22252A]">{wallet === null ? "—" : inr(wallet)}</span>
            </button>
            <button type="button" data-testid="account-orders" onClick={() => nav("/orders")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
              <Package className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">Orders &amp; Reservations</span>
            </button>
            <button type="button" data-testid="account-support" onClick={() => nav("/account/support")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
              <LifeBuoy className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">Help &amp; support</span>
            </button>
          </>
        )}
        {role === "thela_vendor" && (
          <button type="button" onClick={() => nav("/thela")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
            <RadioTower className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">Thela Workspace</span>
          </button>
        )}
        {role === "store_owner" && (
          <button type="button" data-testid="account-store-console" onClick={() => nav("/store")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
            <Store className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">Store Console</span>
          </button>
        )}
        {["store_owner", "thela_vendor"].includes(role) && (
          <button type="button" data-testid="account-support-seller" onClick={() => nav("/account/support")} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
            <LifeBuoy className="h-4 w-4 shrink-0 text-[#4E5659]" /><span className="flex-1 text-sm font-medium text-[#22252A]">Help &amp; support</span>
          </button>
        )}
        <Link to="/terms" className="flex min-h-[52px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
          <FileText className="h-4 w-4 shrink-0 text-slate-400" /><span className="flex-1 text-sm font-medium text-[#353B3E]">Terms &amp; Conditions</span>
        </Link>
        <Link to="/privacy" className="flex min-h-[52px] w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#E8ECEB]">
          <Shield className="h-4 w-4 shrink-0 text-slate-400" /><span className="flex-1 text-sm font-medium text-[#353B3E]">Privacy Policy</span>
        </Link>
      </div>

      <Btn data-testid="account-signout" variant="secondary" onClick={() => { signOut(); nav("/"); }} className="w-full">
        <LogOut className="h-4 w-4" />Sign out
      </Btn>

      {/* Permanent Account Deletion */}
      <section className="rounded-2xl border border-rose-200 bg-[#F7F8F7] p-5 shadow-card">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><Trash2 className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-semibold text-[#22252A]">Delete account permanently</h2>
            <p className="mt-1 text-sm leading-6 text-[#4E5659]">
              This immediately disables sign-in, wipes your profile, saved addresses, cart, and hides/deactivates all store or Thela listings.
            </p>
            <button type="button" onClick={() => { setDeletionOpen(true); setDeletionError(""); }} className="mt-3 min-h-11 rounded-xl border border-rose-300 px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50">
              Delete account
            </button>
          </div>
        </div>
      </section>

      {deletionOpen && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setDeletionOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="w-full max-w-md rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h2 id="delete-account-title" className="text-lg font-semibold text-[#22252A]">Delete your BlipOut account now?</h2>
                <p className="mt-2 text-sm leading-6 text-[#4E5659]">
                  Your access stops immediately and all personal data, saved addresses, carts, and listings are cleared. Any remaining wallet balance is flagged for customer care resolution.
                </p>
              </div>
            </div>
            <label className="mt-5 block text-sm font-medium text-[#353B3E]" htmlFor="delete-account-confirmation">Type DELETE to confirm</label>
            <input id="delete-account-confirmation" autoComplete="off" value={deletionConfirmation} onChange={(event) => setDeletionConfirmation(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#BCC5C2] px-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
            {deletionError && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{deletionError}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={deleting} onClick={() => setDeletionOpen(false)} className="min-h-11 rounded-xl border border-[#BCC5C2] px-4 text-sm font-semibold text-[#353B3E] disabled:opacity-50">Keep account</button>
              <button type="button" disabled={deleting || deletionConfirmation !== "DELETE"} onClick={deleteAccount} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-[#F7F8F7] disabled:cursor-not-allowed disabled:opacity-50">{deleting ? "Deleting…" : "Delete account now"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
