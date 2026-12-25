import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import useLoad from "@/lib/useLoad";
import BackButton from "@/components/BackButton";
import { ChevronRight, Star, LifeBuoy, ReceiptText, Download, Package, Phone, ShoppingBag, Clock, CheckCircle2, XCircle, Truck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toOrder, inr } from "@/lib/normalize";
import { StatusBadge, ErrorState, EmptyState, Btn } from "@/components/Primitives";
import { when } from "@/components/Dash";
import { Tracker, RatingDialog, IssueSheet, AiOrderStatus, ReturnRequest } from "@/components/OrderParts";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";
import OrderDeliveryMap from "@/components/DeliveryMap";

const FINAL = ["delivered", "cancelled"];

const STATUS_STYLE = {
  delivered: { bar: "bg-[#2E7D4F]", icon: CheckCircle2, iconCls: "bg-[#E8ECEB] text-[#2E7D4F]" },
  completed: { bar: "bg-[#2E7D4F]", icon: CheckCircle2, iconCls: "bg-[#E8ECEB] text-[#2E7D4F]" },
  out_for_delivery: { bar: "bg-[#E59500]", icon: Truck, iconCls: "bg-[#FDF3DC] text-amber-600" },
  ready_for_pickup: { bar: "bg-[#E59500]", icon: ShoppingBag, iconCls: "bg-[#FDF3DC] text-[#7A4E00]" },
  preparing: { bar: "bg-[#E59500]", icon: Clock, iconCls: "bg-[#FDF3DC] text-[#7A4E00]" },
  confirmed: { bar: "bg-[#E59500]", icon: Clock, iconCls: "bg-[#FDF3DC] text-[#7A4E00]" },
  cancelled: { bar: "bg-rose-500", icon: XCircle, iconCls: "bg-rose-50 text-rose-600" },
  disputed: { bar: "bg-rose-500", icon: LifeBuoy, iconCls: "bg-rose-50 text-rose-600" },
};

const getStatusStyle = (status) => STATUS_STYLE[status] || { bar: "bg-[#E59500]", icon: Package, iconCls: "bg-[#DDE3E1] text-[#4E5659]" };

const OrderDetail = ({ id }) => {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState(null);
  const [invoiceUrl, setInvoiceUrl] = useState(null);
  const [otpRevealed, setOtpRevealed] = useState(false);
  useEffect(() => () => { if (invoiceUrl) URL.revokeObjectURL(invoiceUrl); }, [invoiceUrl]);
  useEffect(() => {
    if (!invoiceUrl) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setInvoiceUrl(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [invoiceUrl]);

  const load = useCallback(() => {
    api.order(id)
      .then((d) => {
        setOrder(toOrder({ ...(d.order || d), items: d.items || d.order?.items || [], proofs: d.proofs || d.order?.proofs || [] }));
        setError(null);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);
  useEffect(() => { setOrder(null); load(); }, [load]);
  useEffect(() => {
    if (!order || FINAL.includes(order.status)) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [order, load]);

  if (error && !order) return <ErrorState testid="order-error" message={error} onRetry={load} />;
  if (!order) return <Skeleton className="h-[460px] rounded-xl bg-slate-200/70" />;
  const finished = order.status === "delivered";
  const st = getStatusStyle(order.status);
  const canContactStore = Boolean(order.storeId) && order.paymentStatus === "paid" && !order.deliveredAt
    && ["pending", "confirmed", "accepted", "preparing", "ready_for_pickup", "store_handoff", "out_for_delivery", "disputed"].includes(order.status);

  const openInvoice = async () => {
    if (invoiceLoading) return;
    setInvoiceLoading(true);
    setInvoiceError(null);
    try { setInvoiceUrl(URL.createObjectURL(await api.orderInvoice(id))); }
    catch (e) { setInvoiceError(errorMessage(e)); }
    finally { setInvoiceLoading(false); }
  };

  return (
    <div data-testid="order-detail" className="overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
      <div className={`h-1.5 w-full ${st.bar}`} />
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-medium text-[#6D7578]">ORDER #{order.code}</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#22252A]">{order.storeName || "Your order"}</h2>
            {order.createdAt && <p className="mt-0.5 text-xs text-[#6D7578]">Placed {when(order.createdAt)}</p>}
          </div>
          <StatusBadge status={order.status} testid="order-detail-status" />
        </div>

        <div className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/70 p-4">
          <Tracker order={order} />
        </div>

        {order.fulfillment === "delivery" && ["confirmed", "preparing", "ready_for_pickup", "store_handoff", "out_for_delivery"].includes(order.status) && (
          <OrderDeliveryMap orderId={order.id} />
        )}
        {order.fulfillment === "delivery" && (
          <p data-testid="store-delivery-note" className="rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-3.5 py-2.5 text-xs font-medium text-[#C98200]">
            Live delivery map updates whenever your assigned rider shares a fresh location.
          </p>
        )}

        {order.buyerProtection?.deliveryOtp && (
          <div data-testid="buyer-delivery-otp" className="space-y-2.5 rounded-xl border border-[#E59500]/60 bg-[#FDF3DC] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#573700]">Private delivery handover code</p>
                <p className="mt-0.5 text-[11px] font-medium text-[#7A4E00]">
                  Do NOT share over phone, chat, or before inspecting your items. Share only in person once received.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <p className="rounded-lg bg-[#F7F8F7] px-3.5 py-1.5 font-mono text-2xl font-bold tracking-[0.28em] text-[#22252A] ring-1 ring-[#F0CE86]">
                  {otpRevealed ? order.buyerProtection.deliveryOtp : "••••"}
                </p>
                <button
                  type="button"
                  data-testid="toggle-delivery-otp"
                  onClick={() => setOtpRevealed((v) => !v)}
                  className="h-10 rounded-lg border border-[#F0CE86] bg-[#F7F8F7] px-3 text-xs font-semibold text-[#573700] hover:bg-[#F9E5B5]"
                >
                  {otpRevealed ? "Hide" : "Reveal"}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#7A4E00]">
              Confirming this OTP marks the order delivered and starts the 24-hour protection hold before seller payout.
            </p>
          </div>
        )}

        {order.proofUrl && (
          <a data-testid="order-proof" href={order.proofUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-[#CFD6D4]">
            <img src={order.proofUrl} alt="Proof of handover" className="max-h-56 w-full object-cover" />
            <span className="block bg-[#E8ECEB] px-3.5 py-2 text-xs font-medium text-[#4E5659]">Proof of handover uploaded by the store</span>
          </a>
        )}

        <AiOrderStatus order={order} onChanged={load} />

        <div className="overflow-hidden rounded-xl border border-[#CFD6D4]">
          <div className="border-b border-[#CFD6D4] bg-[#E8ECEB] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[#6D7578]">
            Order summary
          </div>
          <ul className="divide-y divide-slate-100">
            {order.items.map((i, k) => (
              <li key={k} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 truncate text-[#22252A]">
                  <span className="mr-1.5 inline-block min-w-[24px] rounded bg-[#DDE3E1] px-1.5 py-0.5 text-center text-xs font-semibold text-[#353B3E] tabular-nums">
                    {i.qty}×
                  </span>
                  {i.name}
                </span>
                <span className="shrink-0 font-medium tabular-nums text-[#22252A]">{inr(i.qty * i.price)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between bg-[#E8ECEB]/70 px-4 py-3.5 text-base font-semibold text-[#22252A]">
              <span>Total</span>
              <span data-testid="order-detail-total" className="font-display tabular-nums">{inr(order.total)}</span>
            </li>
          </ul>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {canContactStore && (
            <Btn variant="blue" data-testid="order-chat-call-store" onClick={() => setChatOpen(true)} className="sm:col-span-2">
              <Phone className="h-4 w-4" /> Chat / Call Store
            </Btn>
          )}
          <Btn data-testid="order-invoice-btn" variant="secondary" disabled={invoiceLoading} onClick={openInvoice}>
            <ReceiptText className="h-4 w-4" />{invoiceLoading ? "Preparing receipt…" : "View receipt"}
          </Btn>
          <Btn data-testid="rate-order-btn" variant={finished ? "teal" : "primary"} disabled={!finished} onClick={() => setRateOpen(true)}>
            <Star className="h-4 w-4" />{order.rating ? `Rated ${order.rating}/5` : "Rate order"}
          </Btn>
          <Btn data-testid="report-issue-btn" variant="secondary" onClick={() => setIssueOpen(true)}>
            <LifeBuoy className="h-4 w-4" /> Report an issue
          </Btn>
          <ReturnRequest order={order} />
        </div>

        {invoiceError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{invoiceError}</p>}
      </div>

      <RatingDialog order={order} open={rateOpen} onOpenChange={setRateOpen} onDone={load} />
      <IssueSheet order={order} open={issueOpen} onOpenChange={setIssueOpen} onDone={load} />
      {canContactStore && (
        <ThelaChatCallModal
          kind="store"
          mode="customer"
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          peerId={order.storeId}
          peerName={order.storeName || "Store"}
        />
      )}
      <Dialog open={!!invoiceUrl} onOpenChange={(o) => !o && setInvoiceUrl(null)}>
        <DialogContent data-testid="invoice-dialog" className="flex h-[85dvh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-3 rounded-2xl p-4">
          <DialogHeader><DialogTitle>Receipt · #{order.code}</DialogTitle><DialogDescription className="sr-only">Order receipt</DialogDescription></DialogHeader>
          {invoiceUrl && <iframe title="Receipt" src={invoiceUrl} className="min-h-0 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7]" />}
          <a href={invoiceUrl || undefined} download={`blipout-receipt-${order.code}.html`} data-testid="invoice-download" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#E59500] text-sm font-semibold text-[#22252A] hover:bg-[#C98200]">
            <Download className="h-4 w-4" /> Download receipt
          </a>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default function Orders() {
  const { isAuthed, loading: authLoading } = useAuth();
  const { orderId } = useParams();
  const [storeNames, setStoreNames] = useState({});
  const state = useLoad(
    () => api.orders().then((response) => asList(response, "orders").map(toOrder)),
    [isAuthed], isAuthed, 15000,
  );
  const list = state.data || [];
  useEffect(() => {
    if (!isAuthed) return;
    api.stores().then((d) => {
      const map = {};
      asList(d, "stores").forEach((s) => { if (s?.id && s?.name) map[String(s.id)] = s.name; });
      setStoreNames(map);
    }).catch(() => null);
  }, [isAuthed]);

  if (!authLoading && !isAuthed) return <Navigate to="/login" replace />;

  const activeCount = list.filter((o) => !FINAL.includes(o.status)).length;
  const doneCount = list.filter((o) => o.status === "delivered").length;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-16">
      <div className={orderId ? "hidden lg:block" : ""}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#22252A] sm:text-3xl">Your orders</h1>
            <p className="mt-1 text-sm text-[#6D7578]">Live updates, delivery codes, receipts, and support in one place.</p>
          </div>
          {!state.loading && list.length > 0 && (
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-3 py-1.5 text-xs font-semibold text-[#E59500]">
                {activeCount} Active
              </div>
              <div className="rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-3 py-1.5 text-xs font-semibold text-[#2E7D4F]">
                {doneCount} Completed
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-6">
        <div className={`space-y-2.5 ${orderId ? "hidden lg:block" : ""}`}>
          {state.loading ? (
            [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl bg-slate-200/70" />)
          ) : state.error ? (
            <ErrorState testid="orders-error" message={state.error} onRetry={state.reload} />
          ) : !list.length ? (
            <EmptyState
              testid="orders-empty"
              title="No orders yet"
              text="Orders you place from local shops and street carts will show up here."
              action={<Link to="/shop" className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#E59500] px-4 text-sm font-semibold text-[#22252A] hover:bg-[#C98200]">Start shopping</Link>}
            />
          ) : (
            list.map((o) => {
              const selected = String(orderId) === String(o.id);
              const st = getStatusStyle(o.status);
              const Icon = st.icon;
              return (
                <Link
                  key={o.id}
                  to={`/orders/${o.id}`}
                  data-testid={`order-row-${o.id}`}
                  className={`flex w-full items-center gap-3.5 rounded-xl border bg-[#F7F8F7] p-4 text-left shadow-card transition-all ${
                    selected
                      ? "border-[#E59500] ring-2 ring-[#F0CE86]"
                      : "border-[#CFD6D4] hover:border-[#E59500]"
                  }`}
                >
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${st.iconCls}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate font-display text-sm font-semibold text-[#22252A]">
                        {o.storeName || storeNames[String(o.storeId)] || `Order #${o.code}`}
                      </span>
                      <span className="font-display text-sm font-bold tabular-nums text-[#22252A]">{inr(o.total)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.status} />
                      {o.status === "cancelled" && o.paymentStatus === "refunded" && (
                        <span className="rounded bg-[#E8ECEB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#2E7D4F]">Refunded</span>
                      )}
                      <span className="text-xs text-[#6D7578]">
                        {[when(o.createdAt), o.itemCount ? `${o.itemCount} ${o.itemCount === 1 ? "item" : "items"}` : null].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              );
            })
          )}
        </div>

        <div className={`lg:sticky lg:top-24 lg:self-start ${orderId ? "" : "hidden lg:block"}`}>
          {orderId ? (
            <>
              <div className="mb-3 lg:hidden"><BackButton fallback="/orders" label="All orders" testid="order-back-btn" /></div>
              <OrderDetail id={orderId} />
            </>
          ) : (
            <div className="grid place-items-center rounded-xl border border-dashed border-[#BCC5C2] bg-[#F7F8F7] p-14 text-center text-sm text-[#6D7578]">
              <Package className="mb-2.5 h-7 w-7 text-slate-400" />
              Select an order to view tracking, OTP code, and receipt
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
