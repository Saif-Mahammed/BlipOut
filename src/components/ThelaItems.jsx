import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Wallet, Zap, Minus, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { openRazorpay } from "@/lib/razorpay";
import { Img } from "@/components/Primitives";

const useMyReservations = () => {
  const { isAuthed, role } = useAuth();
  const [rows, setRows] = useState([]);
  const reload = () => api.myThelaReservations().then((r) => setRows(Array.isArray(r) ? r : [])).catch(() => {});
  useEffect(() => { if (isAuthed && role === "customer") reload(); else setRows([]); }, [isAuthed, role]);
  return [rows, reload];
};

const ItemCard = ({ item, busy, onReserve }) => {
  const max = Math.max(1, Number(item.stockQty || 1));
  const [qty, setQty] = useState(1);
  const soldOut = Number(item.stockQty) < 1;
  return (
    <div data-testid={`thela-item-${item.id}`} className="flex flex-col justify-between rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
      <div className="flex gap-3">
        {item.imageUrl && <Img src={item.imageUrl} name={item.name} className="h-16 w-16 shrink-0 rounded-xl" />}
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-5 text-[#22252A]">{item.name}</p>
          <p className="mt-0.5 truncate text-xs text-[#6D7578]">{item.thelaName}{item.thelaArea ? ` · ${item.thelaArea}` : ""}</p>
          <p className="mt-1 text-sm font-semibold text-[#22252A]">₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} <span className="text-xs font-normal text-[#6D7578]">/ {item.unit}</span></p>
          <p className={`text-xs font-medium ${soldOut ? "text-rose-700" : "text-[#2E7D4F]"}`}>{soldOut ? "Sold out" : `${item.stockQty} ${item.unit} left`}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#CFD6D4] pt-3">
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] text-[#22252A] hover:bg-[#DDE3E1] disabled:opacity-40"><Minus className="h-4 w-4" /></button>
          <span className="min-w-7 text-center text-sm font-semibold tabular-nums text-[#22252A]">{qty}</span>
          <button type="button" aria-label="Increase quantity" disabled={qty >= max} onClick={() => setQty(qty + 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] text-[#22252A] hover:bg-[#DDE3E1] disabled:opacity-40"><Plus className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid={`thela-reserve-${item.id}`} disabled={busy || soldOut} onClick={() => onReserve(item, qty, "razorpay")} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#22252A] px-3.5 text-xs font-semibold text-[#E8ECEB] hover:bg-[#2E333A] disabled:opacity-50"><Zap className="h-3.5 w-3.5" />{busy ? "Reserving…" : `Reserve ₹${qty}`}</button>
          <button type="button" data-testid={`thela-reserve-wallet-${item.id}`} disabled={busy || soldOut} onClick={() => onReserve(item, qty, "wallet")} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-xs font-semibold text-[#22252A] hover:bg-[#DDE3E1] disabled:opacity-50"><Wallet className="h-3.5 w-3.5" />Wallet</button>
        </div>
      </div>
    </div>
  );
};

export default function ThelaItems({ thelas, q = "", onReserved, title = "Street cart items · ₹1/item reservation" }) {
  const { isAuthed } = useAuth();
  const { refreshWallet } = useShop();
  const [reservingId, setReservingId] = useState(null);
  const [latest, setLatest] = useState(null);
  const [mine, reloadMine] = useMyReservations();
  const items = useMemo(() => {
    const flat = thelas
      .flatMap((t) => (t.items || []).map((i) => ({ ...i, thelaName: t.name, thelaId: t.id, thelaArea: t.address || "" })))
      .filter((i) => Number(i.stockQty) > 0);
    const ql = q.toLowerCase();
    return ql ? flat.filter((i) => `${i.name} ${i.thelaName}`.toLowerCase().includes(ql)) : flat;
  }, [thelas, q]);
  const thelaIds = new Set(thelas.map((t) => String(t.id)));
  const active = mine.filter((r) => r.status === "reserved" && (thelas.length !== 1 || thelaIds.has(String(r.thela_store_id ?? r.store_id ?? [...thelaIds][0]))));

  const reserve = async (item, quantity, method) => {
    if (!isAuthed) return toast.error("Sign in as a customer to reserve street cart items.");
    if (reservingId) return;
    setReservingId(item.id);
    try {
      let body = { quantity, paymentMethod: "wallet" };
      if (method === "razorpay") {
        const order = await api.createThelaReservationRazorpayOrder(item.id, quantity);
        const p = await openRazorpay({ ...order, id: order.razorpayOrderId, key: order.keyId, amount: order.amountPaise }, { description: `₹${quantity} BlipOut reservation fee · ${item.name}` });
        body = { quantity, paymentMethod: "razorpay", razorpayOrderId: p.razorpay_order_id, razorpayPaymentId: p.razorpay_payment_id, razorpaySignature: p.razorpay_signature };
      }
      const res = await api.reserveThelaItem(item.id, body);
      setLatest({ otpCode: res?.otpCode, itemName: item.name, thelaName: item.thelaName, quantity, unit: item.unit });
      toast.success(`Reserved! Share OTP ${res?.otpCode} with ${item.thelaName}.`);
      if (method === "wallet") refreshWallet?.();
      reloadMine();
      onReserved?.();
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setReservingId(null); }
  };

  if (!items.length && !active.length && !latest) return null;
  return (
    <section data-testid="thela-items" className="mt-5 overflow-hidden rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-orange-50/50 via-white to-emerald-50/40 px-4 py-3.5 sm:px-5">
        <h2 className="font-display text-base font-semibold text-[#22252A]">{title}</h2>
        <span className="shrink-0 text-xs font-medium text-[#6D7578]">{items.length} in stock</span>
      </div>
      <div className="p-4 sm:p-5">
      {latest && (
        <div data-testid="thela-latest-otp" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB] p-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Reservation confirmed</p>
            <p className="mt-1 text-sm font-semibold text-[#22252A]">{latest.quantity} {latest.unit} × {latest.itemName} ({latest.thelaName})</p>
            <p className="text-xs text-[#4E5659]">Share this OTP with the seller at handover.</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#22252A] px-4 py-2 text-[#F7F8F7]"><KeyRound className="h-4 w-4 text-indigo-300" /><span className="text-xl font-bold tracking-[0.25em]">{latest.otpCode}</span></div>
        </div>
      )}
      {active.length > 0 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-3.5 shadow-card">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#22252A]">{r.quantity} {r.item_unit} × {r.item_name}</p><p className="truncate text-xs text-[#6D7578]">{r.thela_name}</p></div>
              <span className="shrink-0 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold tracking-widest text-indigo-700">OTP {r.otp_code}</span>
            </div>
          ))}
        </div>
      )}
      {items.length > 0 && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((i) => <ItemCard key={i.id} item={i} busy={reservingId === i.id} onReserve={reserve} />)}</div>}
      </div>
    </section>
  );
}
