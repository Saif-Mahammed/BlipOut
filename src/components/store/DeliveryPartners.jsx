import { useState } from "react";
import { toast } from "sonner";
import { Bike, Copy, Plus, ShieldCheck, ShieldOff, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import useLoad from "@/lib/useLoad";
import { Panel, ListSkeleton } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

const inputCls = "h-10 w-full rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C] focus:bg-white";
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
    const text = `BlipOut Driver Login\nURL: ${window.location.origin}/login\nEmail: ${creds.email}\nPassword: ${creds.password}`;
    navigator.clipboard?.writeText(text).then(() => toast.success("Login credentials copied"));
  };

  const list = partners.data || [];

  return (
    <div className="space-y-4">
      {lastCreated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D8CBB8] bg-[#FAF7F2] p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1C1915]">Driver credentials ready for {lastCreated.name}</p>
            <p className="mt-0.5 truncate text-xs text-[#5C544B]">Email: {lastCreated.email} · Password: {lastCreated.password}</p>
          </div>
          <Btn onClick={() => copyCreds(lastCreated)} className="h-11 bg-[#1C1915] text-white hover:bg-[#332D26]">
            <Copy className="mr-1.5 h-3.5 w-3.5" />Copy Login
          </Btn>
        </div>
      )}

      <Panel
        title={<span className="flex items-center gap-2"><Bike className="h-4 w-4 text-[#7C5E3C]" />Store Delivery Team</span>}
        meta={`${list.length} driver${list.length === 1 ? "" : "s"}`}
        right={
          <Btn onClick={() => setOpen(true)} className="h-10 bg-[#1C1915] text-white hover:bg-[#332D26]">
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
          <ul className="divide-y divide-[#EDE6DA]">
            {list.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#1C1915]">{p.full_name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.status === "approved" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                      {p.status === "approved" ? "Active" : "Paused"}
                    </span>
                    <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] text-[#5C544B] ring-1 ring-[#E5DDD0]">
                      {p.active_orders || 0} active
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-[#5C544B]">{p.email} · {p.phone} · {p.vehicle_type || "two_wheeler"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleStatus(p)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#1C1915] hover:bg-[#EFE8DC]"
                >
                  {p.status === "approved" ? <ShieldOff className="h-3.5 w-3.5 text-amber-700" /> : <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />}
                  {p.status === "approved" ? "Pause" : "Activate"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1C1915]"><UserPlus className="h-4 w-4 text-[#7C5E3C]" />Add Store Delivery Partner</DialogTitle>
            <DialogDescription className="text-[#5C544B]">Issue login credentials for your delivery rider. They can sign in on the app to view and complete assigned deliveries.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C544B]">Full Name</label>
              <input required value={form.fullName} onChange={set("fullName")} placeholder="e.g. Ravi Kumar" className={inputCls} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C544B]">Email</label>
                <input required type="email" value={form.email} onChange={set("email")} placeholder="driver@store.com" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C544B]">Phone</label>
                <input required value={form.phone} onChange={set("phone")} placeholder="9876543210" className={inputCls} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C544B]">Temporary Password</label>
                <input required minLength={6} type="text" value={form.password} onChange={set("password")} placeholder="Min 6 chars" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C544B]">Vehicle</label>
                <select value={form.vehicleType} onChange={set("vehicleType")} className={inputCls}>
                  <option value="two_wheeler">Two-wheeler</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="three_wheeler">Auto / 3-wheeler</option>
                  <option value="on_foot">On foot</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-xl border border-[#E5DDD0] px-4 text-sm font-medium text-[#5C544B]">Cancel</button>
              <Btn type="submit" disabled={busy} className="h-10 bg-[#1C1915] px-5 text-white hover:bg-[#332D26]">{busy ? "Creating…" : "Create Driver"}</Btn>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
