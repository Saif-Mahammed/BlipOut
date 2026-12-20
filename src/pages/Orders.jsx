import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import BackButton from "@/components/BackButton";
import { ChevronRight, Star, LifeBuoy, ReceiptText, Download, Package, Phone } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toOrder, inr } from "@/lib/normalize";
import { StatusBadge, ErrorState, EmptyState, Btn } from "@/components/Primitives";
import { Tracker, RatingDialog, IssueSheet, AiOrderStatus, ReturnRequest } from "@/components/OrderParts";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

const FINAL = ["delivered", "cancelled"];
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

const OrderDetail = ({ id }) => {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState(null);
  const [invoiceUrl, setInvoiceUrl] = useState(null);
  useEffect(() => () => { if (invoiceUrl) URL.revokeObjectURL(invoiceUrl); }, [invoiceUrl]);
  useEffect(() => {
    if (!invoiceUrl) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setInvoiceUrl(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [invoiceUrl]);

  const load = useCallback(() => api.order(id).then((d) => { setOrder(toOrder({ ...(d.order || d), items: d.items || d.order?.items || [], proofs: d.proofs || d.order?.proofs || [] })); setError(null); }).catch((e) => setError(errorMessage(e))), [id]);
  useEffect(() => { setOrder(null); load(); }, [load]);
  useEffect(() => {
    if (!order || FINAL.includes(order.status)) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [order, load]);

  if (error && !order) return <ErrorState testid="order-error" message={error} onRetry={load} />;
  if (!order) return <Skeleton className="h-[480px] rounded-2xl bg-slate-200/70" />;
  const finished = order.status === "delivered";
  const canContactStore = Boolean(order.storeId) && !["cancelled", "delivery_failed", "returned"].includes(order.status) && (
    order.status !== "delivered"
    || (order.createdAt && Date.now() - new Date(order.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000)
  );

  const openInvoice = async () => {
    if (invoiceLoading) return;
    setInvoiceLoading(true);
    setInvoiceError(null);
    try { setInvoiceUrl(URL.createObjectURL(await api.orderInvoice(id))); }
    catch (e) { setInvoiceError(errorMessage(e)); }
    finally { setInvoiceLoading(false); }
  };

  return (
    <div data-testid="order-detail" className="space-y-5 rounded-2xl border border-slate-200 bg-white shadow-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Order #{order.code}</p>
          <p className="mt-0.5 text-lg font-semibold tracking-tight text-slate-900">{order.storeName || "Your order"}</p>
        </div>
        <StatusBadge status={order.status} testid="order-detail-status" />
      </div>
      <Tracker order={order} />
      {order.fulfillment === "delivery" && <p data-testid="store-delivery-note" className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">Delivery, if offered, is arranged directly between you and the store. BlipOut does not coordinate or verify it.</p>}
      {order.proofUrl && <a data-testid="order-proof" href={order.proofUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-slate-200"><img src={order.proofUrl} alt="Proof of handover" className="max-h-56 w-full object-cover" /><span className="block px-3 py-2 text-xs font-medium text-slate-600">Proof of handover uploaded by the store</span></a>}
      {order.buyerProtection?.deliveryOtp && <div data-testid="buyer-delivery-otp" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"><p className="text-xs font-medium text-slate-600">Share this code with the store only when you receive the order</p><p className="mt-1 font-mono text-2xl font-bold tracking-[0.35em] text-slate-900">{order.buyerProtection.deliveryOtp}</p></div>}
      <AiOrderStatus order={order} onChanged={load} />
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
        {order.items.map((i, k) => (
          <li key={k} className="flex justify-between px-3 py-2 text-sm"><span className="text-slate-700">{i.qty} × {i.name}</span><span className="tabular-nums text-slate-900">{inr(i.qty * i.price)}</span></li>
        ))}
        <li className="flex justify-between px-3 py-2 text-sm font-semibold"><span>Total</span><span data-testid="order-detail-total" className="tabular-nums">{inr(order.total)}</span></li>
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        {canContactStore && (
          <Btn data-testid="order-chat-call-store" variant="secondary" onClick={() => setChatOpen(true)} className="sm:col-span-2">
            <Phone className="h-4 w-4" />
            Chat / Call Store
          </Btn>
        )}
        <Btn data-testid="order-invoice-btn" variant="secondary" disabled={invoiceLoading} onClick={openInvoice}><ReceiptText className="h-4 w-4" />{invoiceLoading ? "Preparing receipt…" : "View receipt / bill"}</Btn>
        <Btn data-testid="rate-order-btn" disabled={!finished} onClick={() => setRateOpen(true)}><Star className="h-4 w-4" />{order.rating ? `Rated ${order.rating}/5` : "Rate order"}</Btn>
        <Btn data-testid="report-issue-btn" variant="secondary" onClick={() => setIssueOpen(true)}><LifeBuoy className="h-4 w-4" />Report an issue</Btn>
        <ReturnRequest order={order} />
      </div>
      {invoiceError && <p role="alert" className="text-sm text-red-600">{invoiceError}</p>}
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
          {invoiceUrl && <iframe title="Receipt" src={invoiceUrl} className="min-h-0 flex-1 rounded-xl border border-slate-200 bg-white" />}
          <a href={invoiceUrl || undefined} download={`blipout-receipt-${order.code}`} data-testid="invoice-download" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white"><Download className="h-4 w-4" />Download receipt</a>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default function Orders() {
  const { isAuthed, loading: authLoading } = useAuth();
  const { orderId } = useParams();
  const [state, setState] = useState({ loading: true, error: null, list: [] });
  const [storeNames, setStoreNames] = useState({});

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    api.orders()
      .then((d) => setState({ loading: false, error: null, list: asList(d, "orders").map(toOrder) }))
      .catch((e) => setState({ loading: false, error: errorMessage(e), list: [] }));
  }, []);
  useEffect(() => { if (isAuthed) load(); }, [isAuthed, load]);
  useEffect(() => {
    if (!isAuthed) return;
    api.stores().then((d) => {
      const map = {};
      asList(d, "stores").forEach((s) => { if (s?.id && s?.name) map[String(s.id)] = s.name; });
      setStoreNames(map);
    }).catch(() => null);
  }, [isAuthed]);

  if (!authLoading && !isAuthed) return <Navigate to="/login" replace />;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16">
      <div className={orderId ? "hidden lg:block" : ""}>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Orders</h1>
        <p className="mt-2 text-sm text-slate-500">Track store updates, receipts, refunds and support in one place.</p>
      </div>
      <div className="mt-4 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-6">
        <div className={`space-y-2 ${orderId ? "hidden lg:block" : ""}`}>
          {state.loading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl bg-slate-200/70" />)
            : state.error ? <ErrorState testid="orders-error" message={state.error} onRetry={load} />
            : !state.list.length ? <EmptyState testid="orders-empty" title="No orders yet" text="Your orders will show up here." action={<Link to="/shop" className="mt-4 inline-block text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">Start shopping</Link>} />
            : state.list.map((o) => (
              <Link key={o.id} to={`/orders/${o.id}`} data-testid={`order-row-${o.id}`}
                className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-card transition-colors ${String(orderId) === String(o.id) ? "border-slate-900" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{o.storeName || storeNames[String(o.storeId)] || `Order #${o.code}`}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{[when(o.createdAt), o.items.length ? `${o.items.length} ${o.items.length === 1 ? "item" : "items"}` : null, inr(o.total)].filter(Boolean).join(" · ")}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            ))}
        </div>
        <div className={`lg:sticky lg:top-24 lg:self-start ${orderId ? "" : "hidden lg:block"}`}>
          {orderId ? (
            <>
              <div className="mb-2 lg:hidden"><BackButton fallback="/orders" label="All orders" testid="order-back-btn" /></div>
              <OrderDetail id={orderId} />
            </>
          ) : (
            <div className="grid place-items-center rounded-2xl border border-dashed border-slate-300 p-12 text-center text-sm text-slate-500"><Package className="mb-2 h-6 w-6" />Select an order to see its details</div>
          )}
        </div>
      </div>
    </div>
  );
}
