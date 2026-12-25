import { useState } from "react";
import { toast } from "sonner";
import { Bike, Copy, Plus, ShieldCheck, ShieldOff, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import useLoad from "@/lib/useLoad";
import { Panel, ListSkeleton } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

const inputCls = "h-10 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm text-[#22252A] outline-none focus:border-[#4E5659] focus:bg-[#F7F8F7]";
const EMPTY = { fullName: "", email: "", phone: "", password: "", vehicleType: "two_wheeler" };

export default function DeliveryPartners({ storeId }) {
  const partners = useLoad(() => api.storeDeliveryPartners(storeId), [storeId], !!storeId);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);

  const set = (k) => (e) => setForm((prev) => ({ ...prev, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const created = await api.createStoreDeliveryPartner(storeId, form);
      toast.success(`Delivery partner ${created.full_name} created`);
      setLastCreated({ email: form.email, password: form.password, name: created.full_name });
      setForm(EMPTY);
      setOpen(false);
      await partners.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (p) => {
    const nextStatus = p.status === "approved" ? "suspended" : "approved";
    try {
      await api.updateStoreDeliveryPartner(storeId, p.id, { status: nextStatus });
      toast.success(nextStatus === "approved" ? `${p.full_name} activated` : `${p.full_name} paused`);
      await partners.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const copyCreds = (creds) => {
    const text = `BlipOut Driver Login\nURL: ${window.location.origin}/delivery-partner\nEmail: ${creds.email}\nPassword: ${creds.password}`;
    navigator.clipboard?.writeText(text).then(() => toast.success("Login credentials copied"));
  };

  const list = partners.data || [];

  return (
    <div className="space-y-4">
      {lastCreated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BCC5C2] bg-[#E8ECEB] p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#22252A]">Driver credentials ready for {lastCreated.name}</p>
            <p className="mt-0.5 truncate text-xs text-[#4E5659]">Email: {lastCreated.email} · Password: {lastCreated.password}</p>
          </div>
          <Btn onClick={() => copyCreds(lastCreated)} className="h-11 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A]">
            <Copy className="mr-1.5 h-3.5 w-3.5" />Copy Login
          </Btn>
        </div>
      )}

      <Panel
        title={<span className="flex items-center gap-2"><Bike className="h-4 w-4 text-[#4E5659]" />Store Delivery Team</span>}
        meta={`${list.length} driver${list.length === 1 ? "" : "s"}`}
        right={
          <Btn onClick={() => setOpen(true)} className="h-10 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A]">
            <Plus className="mr-1.5 h-4 w-4" />Add Driver
          </Btn>
        }
      >
        {partners.loading && !list.length ? (
          <div className="p-4"><ListSkeleton rows={3} /></div>
        ) : partners.error ? (
          <div className="p-4"><ErrorState message={partners.error} onRetry={partners.reload} /></div>
        ) : !list.length ? (
          <div className="p-4">
            <EmptyState
              title="No delivery partners yet"
              text="Create login credentials for your delivery riders so they can sign in and fulfill orders assigned by your store."
            />
          </div>
        ) : (
          <ul className="divide-y divide-[#CFD6D4]">
            {list.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#22252A]">{p.full_name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.status === "approved" ? "bg-[#E8ECEB] text-[#2E7D4F]" : "bg-[#FDF3DC] text-[#7A4E00]"}`}>
                      {p.status === "approved" ? "Active" : "Paused"}
                    </span>
                    <span className="rounded-full bg-[#E8ECEB] px-2 py-0.5 text-[11px] text-[#4E5659] ring-1 ring-[#CFD6D4]">
                      {p.active_orders || 0} active
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-[#4E5659]">{p.email} · {p.phone} · {p.vehicle_type || "two_wheeler"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleStatus(p)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3.5 text-xs font-semibold text-[#22252A] hover:bg-[#D6DDDB]"
                >
                  {p.status === "approved" ? <ShieldOff className="h-3.5 w-3.5 text-amber-700" /> : <ShieldCheck className="h-3.5 w-3.5 text-[#2E7D4F]" />}
                  {p.status === "approved" ? "Pause" : "Activate"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md bg-[#F7F8F7]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#22252A]"><UserPlus className="h-4 w-4 text-[#4E5659]" />Add Store Delivery Partner</DialogTitle>
            <DialogDescription className="text-[#4E5659]">Issue login credentials for your delivery rider. They can sign in on the app to view and complete assigned deliveries.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4E5659]">Full Name</label>
              <input required value={form.fullName} onChange={set("fullName")} placeholder="e.g. Ravi Kumar" className={inputCls} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4E5659]">Email</label>
                <input required type="email" value={form.email} onChange={set("email")} placeholder="driver@store.com" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4E5659]">Phone</label>
                <input required value={form.phone} onChange={set("phone")} placeholder="9876543210" className={inputCls} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4E5659]">Temporary Password</label>
                <input required minLength={6} type="text" value={form.password} onChange={set("password")} placeholder="Min 6 chars" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4E5659]">Vehicle</label>
                <select value={form.vehicleType} onChange={set("vehicleType")} className={inputCls}>
                  <option value="two_wheeler">Two-wheeler</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="three_wheeler">Auto / 3-wheeler</option>
                  <option value="on_foot">On foot</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-xl border border-[#CFD6D4] px-4 text-sm font-medium text-[#4E5659]">Cancel</button>
              <Btn type="submit" disabled={busy} className="h-10 bg-[#22252A] px-5 text-[#F7F8F7] hover:bg-[#2E333A]">{busy ? "Creating…" : "Create Driver"}</Btn>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
