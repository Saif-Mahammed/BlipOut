import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Clock3, Bike } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { inr, toOrder } from "@/lib/normalize";
import { StatusBadge, EmptyState, ErrorState, Btn } from "@/components/Primitives";
import { KindBadge, SubTabs, ListSkeleton, when } from "@/components/Dash";

const NEW = ["pending", "placed", "new"];
const BUCKETS = {
  new: (s) => NEW.includes(s),
  preparing: (s) => ["confirmed", "preparing"].includes(s),
  moving: (s) => ["ready_for_pickup", "store_handoff", "out_for_delivery"].includes(s),
  done: (s) => ["delivered", "cancelled"].includes(s),
};
const NEXT = {
  delivery: { new: ["confirmed", "Accept Order"], confirmed: ["preparing", "Start preparing"], preparing: ["ready_for_pickup", "Ready for handoff"], ready_for_pickup: ["store_handoff", "Start store delivery"] },
  pickup: { new: ["confirmed", "Accept Order"], confirmed: ["preparing", "Start preparing"], preparing: ["ready_for_pickup", "Mark Ready for Pickup"] },
};

const OrderCard = ({ o, onChanged, drivers = [] }) => {
  const [busy, setBusy] = useState(false);
  const kind = o.fulfillment === "pickup" ? "pickup" : "delivery";
  const next = NEXT[kind][NEW.includes(o.status) ? "new" : o.status];
  const [deliveryOtp, setDeliveryOtp] = useState("");
  const [items, setItems] = useState(o.items || []);
  const [assigning, setAssigning] = useState(false);

  const assignDriver = async (partnerId) => {
    if (!partnerId || assigning) return;
    setAssigning(true);
    try {
      const res = await api.assignOrderPartner(o.id, partnerId);
      toast.success(`Assigned to ${res.partnerName || "delivery partner"}`);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setAssigning(false);
    }
  };

  useEffect(() => {
    setItems(o.items || []);
  }, [o.items]);

  useEffect(() => {
    if (o.items?.length) return undefined;
    let live = true;
    api.order(o.id)
      .then((d) => {
        if (!live) return;
        const full = toOrder({ ...(d.order || d), items: d.items || d.order?.items || [] });
        if (full.items?.length) setItems(full.items);
      })
      .catch(() => null);
    return () => { live = false; };
  }, [o.id, o.items]);

  const advance = async () => {
    setBusy(true);
    try {
      if (NEW.includes(o.status)) {
        await api.updateOrderStatus(o.id, "confirmed");
        try {
          await api.updateOrderStatus(o.id, "preparing");
          toast.success(`Order #${o.code} accepted — preparation started`);
        } catch (error) {
          onChanged("preparing");
          toast.error(`Order #${o.code} was accepted, but could not move to Preparing. ${errorMessage(error)}`);
          return;
        }
        onChanged("preparing");
      } else {
        await api.updateOrderStatus(o.id, next[0]);
        toast.success(`Order #${o.code} updated`);
        onChanged();
      }
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const verifyOtp = async () => {
    setBusy(true);
    try {
      await api.verifyDeliveryOtp(o.id, deliveryOtp);
      toast.success("Buyer confirmed the handoff");
      setDeliveryOtp("");
      onChanged();
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };

  return (
    <li data-testid={`queue-order-${o.id}`} className={`space-y-3 p-4 sm:p-5 ${NEW.includes(o.status) ? "bg-[#E8ECEB]" : "bg-[#F7F8F7]"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[#22252A]">Order #{o.code}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-[#6D7578]"><Clock3 className="h-3 w-3" />{when(o.createdAt)}</p></div>
        <KindBadge kind={kind} />
        <StatusBadge status={o.status} />
      </div>
      {NEW.includes(o.status) && o.autoCancelAt && <p data-testid={`autocancel-${o.id}`} className="rounded-lg bg-[#FDF3DC] px-3 py-1.5 text-xs font-medium text-[#7A4E00]">Accept by {new Date(o.autoCancelAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })} — Blip AI auto-cancels &amp; refunds after that</p>}
      {o.status === "cancelled" && o.cancelReason && <p className="text-xs text-rose-700">Cancelled: {o.cancelReason}</p>}
      <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-[#F7F8F7]/80 p-3 text-sm">
        <div className="min-w-0 flex-1 space-y-1">{items.length ? items.map((i, index) => <p key={`${i.name}-${index}`} className="text-[#353B3E]"><span className="font-medium">{i.qty} ×</span> {i.name}</p>) : <p className="text-[#6D7578]">Order items</p>}</div>
        <div className="shrink-0 text-right"><p className="text-[11px] text-[#6D7578]">Order total</p><p className="mt-0.5 font-semibold tabular-nums text-[#22252A]">{inr(o.total)}</p></div>
      </div>
      {(o.customerName || o.addressLabel) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#4E5659]">
          {o.customerName && <span className="font-medium text-[#22252A]">{o.customerName}</span>}
          {kind === "delivery" && o.addressLabel && <span className="w-full break-words text-[#6D7578]">Customer location: {o.addressLabel}</span>}
        </div>
      )}
      {kind === "pickup" && !["delivered", "cancelled", "returned"].includes(o.status) && (
        <p data-testid={`pickup-assignment-note-${o.id}`} className="rounded-xl bg-[#E8ECEB] px-3 py-2 text-sm text-[#4E5659]">Customer pickup: the customer collects this order. No delivery rider is assigned.</p>
      )}
      {kind === "delivery" && ["confirmed", "preparing", "ready_for_pickup", "store_handoff", "out_for_delivery"].includes(o.status) && (
        <p data-testid={`delivery-assignment-${o.id}`} className="rounded-xl bg-[#FDF3DC] px-3 py-2 text-sm text-[#C98200]">
          {o.deliveryPartnerId ? `Assigned to ${o.deliveryPartnerName || drivers.find((driver) => driver.id === o.deliveryPartnerId)?.full_name || "your store rider"}` : ["ready_for_pickup", "store_handoff"].includes(o.status) ? "Waiting for an available store rider. Assignment retries at handoff or when a rider comes online." : "An available store rider will be assigned when this delivery is marked ready."}
        </p>
      )}
      {kind === "delivery" && drivers.length > 0 && ["confirmed", "preparing", "ready_for_pickup", "store_handoff"].includes(o.status) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 py-2">
          <Bike className="h-4 w-4 shrink-0 text-[#4E5659]" />
          <select
            aria-label="Assign delivery partner"
            disabled={assigning}
            value={o.deliveryPartnerId || ""}
            onChange={(e) => assignDriver(e.target.value)}
            className="h-10 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-xs font-medium text-[#22252A] outline-none"
          >
            <option value="">{assigning ? "Assigning…" : "Assign to your delivery partner…"}</option>
            {drivers.filter((d) => d.status === "approved" || d.id === o.deliveryPartnerId).map((d) => (
              <option key={d.id} value={d.id} disabled={d.id !== o.deliveryPartnerId && (!d.is_available || d.is_active === false)}>{d.full_name}{!d.is_available ? " — offline" : ""}</option>
            ))}
          </select>
        </div>
      )}
      {next && (
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          {NEW.includes(o.status) && (
            <Btn data-testid={`decline-${o.id}`} variant="secondary" disabled={busy} className="h-10" onClick={async () => {
              setBusy(true);
              try { const d = await api.cancelOrder(o.id, { reason: "Declined by store", by: "store" }); toast.success(d?.refund ? "Declined — customer auto-refunded" : "Order declined"); onChanged(); }
              catch (e) { toast.error(errorMessage(e)); }
              setBusy(false);
            }}>Decline</Btn>
          )}
          <Btn data-testid={`advance-${o.id}`} disabled={busy} onClick={advance} className="h-11 sm:min-w-48">{busy ? "Updating…" : next[1]}</Btn>
        </div>
      )}
      {((kind === "delivery" && o.status === "store_handoff") || (kind === "pickup" && o.status === "ready_for_pickup")) && o.protectionState !== "SETTLED" && <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input data-testid={`otp-input-${o.id}`} aria-label="Buyer handoff code" value={deliveryOtp} onChange={(e) => setDeliveryOtp(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" placeholder="Buyer’s 4-digit code" className="h-11 min-w-0 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm text-center tracking-[0.3em]" />
        <Btn data-testid={`verify-delivery-otp-${o.id}`} disabled={busy || deliveryOtp.length !== 4} onClick={verifyOtp} className="h-11">Confirm handoff</Btn>
      </div>}
    </li>
  );
};

export default function OrderQueue({ orders, storeId }) {
  const [tab, setTab] = useState("new");
  const [drivers, setDrivers] = useState([]);
  const list = [...(orders.data || [])].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const resolvedStoreId = storeId || list[0]?.storeId;

  useEffect(() => {
    if (!resolvedStoreId) return;
    api.storeDeliveryPartners(resolvedStoreId).then((d) => setDrivers(Array.isArray(d) ? d : [])).catch(() => null);
  }, [resolvedStoreId]);

  const count = (k) => list.filter((o) => BUCKETS[k](o.status)).length;
  const shown = list.filter((o) => BUCKETS[tab](o.status));
  const onOrderChanged = (nextTab) => {
    if (nextTab) setTab(nextTab);
    orders.reload();
  };
  return (
    <div className="space-y-4">
      <SubTabs prefix="queue-tab" value={tab} onChange={setTab}
        tabs={[["new", "New", count("new")], ["preparing", "Preparing", count("preparing")], ["moving", "Ready / Handoff", count("moving")], ["done", "Delivered / Cancelled", count("done")]]} />
      <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        {orders.loading ? <ListSkeleton /> : orders.error ? <div className="p-4"><ErrorState testid="queue-error" message={orders.error} onRetry={orders.reload} /></div>
          : !shown.length ? <div className="p-4"><EmptyState testid="queue-empty" title="Nothing here right now" text="New orders appear automatically." /></div>
          : <ul className="divide-y divide-slate-100">{shown.map((o) => <OrderCard key={o.id} o={o} drivers={drivers} onChanged={onOrderChanged} />)}</ul>}
      </div>
    </div>
  );
}
