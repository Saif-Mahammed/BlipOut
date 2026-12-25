import { useState } from "react";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, Clock3, LocateFixed } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Btn } from "@/components/Primitives";

const cls = "h-11 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm text-[#22252A] outline-none focus:border-slate-400 focus:bg-[#F7F8F7]";
const TYPES = [["proprietorship", "Proprietorship"], ["individual", "Individual"], ["partnership", "Partnership"], ["llp", "LLP"], ["private_limited", "Private limited"], ["public_limited", "Public limited"]];
const STATE = {
  VERIFIED: [ShieldCheck, "Verified seller", "Your store is verified and payouts are enabled.", "border-[#CFD6D4] bg-[#E8ECEB] text-emerald-800"],
  SUBMITTED: [Clock3, "Verification in review", "We're checking your documents. This usually takes under a day.", "border-[#F0CE86] bg-[#FDF3DC] text-[#7A4E00]"],
  UNDER_REVIEW: [Clock3, "Verification in review", "We're checking your documents. This usually takes under a day.", "border-[#F0CE86] bg-[#FDF3DC] text-[#7A4E00]"],
  REJECTED: [ShieldAlert, "Verification needs changes", "Please correct the details below and resubmit.", "border-rose-200 bg-rose-50 text-rose-800"],
};
const Field = ({ label, span, children }) => <label className={span ? "sm:col-span-2" : ""}><span className="mb-1 block text-xs font-medium text-[#4E5659]">{label}</span>{children}</label>;

export default function SellerKyc({ storeId, store, onSubmitted }) {
  const status = store?.kycStatus || "PENDING_VERIFICATION";
  const [open, setOpen] = useState(!["VERIFIED", "SUBMITTED", "UNDER_REVIEW"].includes(status));
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ legalName: store?.legal_name || store?.name || "", businessType: "proprietorship", panNumber: "", gstRegistered: false, gstin: "", bankAccountName: "", bankAccountNumber: "", bankIfsc: "", addressLine1: store?.address_line_1 || "", addressLine2: "", locality: store?.locality_name || "", city: store?.city || "", state: store?.state || "", pincode: store?.pincode || "", latitude: store?.lat ?? "", longitude: store?.lng ?? "", razorpayTermsAccepted: false });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const [Icon, title, text, tone] = STATE[status] || [ShieldAlert, "Verify your store", "Verification is required before customers can discover you and payouts can start.", "border-indigo-200 bg-indigo-50 text-indigo-900"];

  const locate = () => navigator.geolocation?.getCurrentPosition(({ coords }) => setF((s) => ({ ...s, latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) })), () => toast.error("Allow location access to fill coordinates"));
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.submitStoreKyc(storeId, { ...f, panNumber: f.panNumber.toUpperCase(), bankIfsc: f.bankIfsc.toUpperCase(), latitude: Number(f.latitude), longitude: Number(f.longitude), addressLine2: f.addressLine2 || undefined, gstin: f.gstRegistered ? f.gstin : "" });
      toast.success("Verification submitted");
      setOpen(false); onSubmitted?.();
    } catch (err) { toast.error(errorMessage(err)); }
    setBusy(false);
  };

  return (
    <div data-testid="seller-kyc" className="overflow-hidden rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
      <div className={`flex flex-wrap items-start gap-3 p-4 ${open && status !== "VERIFIED" ? "rounded-t-2xl border-b" : "rounded-2xl"} ${tone}`}>
        <Icon className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1"><p data-testid="seller-kyc-status" className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-xs opacity-90">{store?.kyc_rejection_reason && status === "REJECTED" ? store.kyc_rejection_reason : text}</p></div>
        {!open && status !== "VERIFIED" && <button type="button" data-testid="seller-kyc-edit" onClick={() => setOpen(true)} className="text-xs font-semibold underline-offset-4 hover:underline">Update details</button>}
      </div>
      {open && status !== "VERIFIED" && (
        <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-2">
          <Field label="Legal name (as on PAN)" span><input data-testid="kyc-legal-name" required minLength={2} value={f.legalName} onChange={set("legalName")} className={cls} /></Field>
          <Field label="Business type"><select data-testid="kyc-business-type" value={f.businessType} onChange={set("businessType")} className={cls}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="PAN"><input data-testid="kyc-pan" required pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" maxLength={10} value={f.panNumber} onChange={set("panNumber")} className={`${cls} uppercase`} placeholder="ABCDE1234F" /></Field>
          <label className="flex items-center gap-2 text-sm text-[#353B3E] sm:col-span-2"><input type="checkbox" data-testid="kyc-gst" checked={f.gstRegistered} onChange={set("gstRegistered")} className="h-4 w-4" />GST registered</label>
          {f.gstRegistered && <Field label="GSTIN" span><input data-testid="kyc-gstin" required value={f.gstin} onChange={set("gstin")} className={`${cls} uppercase`} /></Field>}
          <Field label="Bank account holder name" span><input data-testid="kyc-bank-name" required minLength={2} value={f.bankAccountName} onChange={set("bankAccountName")} className={cls} /></Field>
          <Field label="Account number"><input data-testid="kyc-bank-account" required inputMode="numeric" pattern="[0-9 ]{5,40}" value={f.bankAccountNumber} onChange={set("bankAccountNumber")} className={cls} /></Field>
          <Field label="IFSC"><input data-testid="kyc-ifsc" required pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" maxLength={11} value={f.bankIfsc} onChange={set("bankIfsc")} className={`${cls} uppercase`} placeholder="SBIN0001234" /></Field>
          <Field label="Address line 1" span><input data-testid="kyc-address1" required minLength={4} value={f.addressLine1} onChange={set("addressLine1")} className={cls} /></Field>
          <Field label="Locality"><input required minLength={2} value={f.locality} onChange={set("locality")} className={cls} /></Field>
          <Field label="City"><input required minLength={2} value={f.city} onChange={set("city")} className={cls} /></Field>
          <Field label="State"><input required minLength={2} value={f.state} onChange={set("state")} className={cls} /></Field>
          <Field label="Pincode"><input data-testid="kyc-pincode" required inputMode="numeric" pattern="\d{6}" maxLength={6} value={f.pincode} onChange={set("pincode")} className={cls} /></Field>
          <div className="flex items-end gap-2 sm:col-span-2">
            <Field label="Store location"><input readOnly required value={f.latitude !== "" ? `${f.latitude}, ${f.longitude}` : ""} placeholder="Use current location" className={cls} /></Field>
            <Btn data-testid="kyc-locate" variant="secondary" onClick={locate} className="shrink-0"><LocateFixed className="h-4 w-4" />Locate</Btn>
          </div>
          <label className="flex items-start gap-2 text-xs leading-5 text-[#4E5659] sm:col-span-2"><input type="checkbox" required data-testid="kyc-terms" checked={f.razorpayTermsAccepted} onChange={set("razorpayTermsAccepted")} className="mt-0.5 h-4 w-4" />I agree to Razorpay's terms for payouts to this bank account.</label>
          <Btn type="submit" data-testid="kyc-submit" disabled={busy || f.latitude === ""} className="sm:col-span-2">{busy ? "Submitting…" : "Submit for verification"}</Btn>
        </form>
      )}
    </div>
  );
}
