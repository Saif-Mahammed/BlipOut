import { useEffect, useState } from "react";
import { Star, Check, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { api, errorMessage } from "@/lib/api";
import { useShop } from "@/context/ShopContext";
import { Btn } from "@/components/Primitives";

const STEP_OF = { pending: 0, placed: 0, new: 0, confirmed: 1, preparing: 2, ready_for_pickup: 2, store_handoff: 3, out_for_delivery: 3, delivered: 3 };
const SUBTEXT = {
  confirmed: "The store has your order",
  preparing: "The store is packing your items",
  ready_for_pickup: "Ready at the store for pickup",
  store_handoff: "The store has started its own delivery",
};

export const Tracker = ({ order }) => {
  if (order.status === "cancelled") return (
    <div data-testid="tracker-cancelled" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
      <p className="font-semibold">Order cancelled{order.cancelledBy === "store" ? " by the store" : ""}</p>
      {order.cancelReason && <p className="mt-0.5 text-xs">{order.cancelReason}</p>}
    </div>
  );
  const pickup = order.fulfillment === "pickup";
  const idx = order.status === "ready_for_pickup" && pickup ? 3 : STEP_OF[order.status] ?? 0;
  const steps = [
    ["placed", "Order Placed"],
    ["accepted", "Accepted by Store"],
    ["progress", "Preparing"],
    ["completed", order.status === "delivered" ? (pickup ? "Picked up" : "Delivered by Store") : (pickup ? "Ready for Pickup" : "Store Delivery")],
  ];
  return (
    <ol data-testid="order-tracker" className="relative">
      {steps.map(([k, label], i) => {
        const done = i < idx || (order.status === "delivered" && i === 3);
        const current = i === idx && order.status !== "delivered";
        const sub = current ? SUBTEXT[order.status] : null;
        return (
          <li key={k} data-testid={`tracker-step-${k}`} className="relative flex gap-3.5 pb-6 last:pb-0">
            {i < steps.length - 1 && <span className={`absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5 rounded-full transition-colors duration-500 ${i < idx ? "bg-slate-900" : "bg-slate-200"}`} />}
            <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-500 ${done || i < idx ? "bg-slate-900" : current ? "bg-white ring-2 ring-slate-900" : "bg-white ring-2 ring-slate-200"}`}>
              {done || i < idx ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} /> : current ? <span className="live-ping absolute h-full w-full rounded-full bg-slate-900/20" /> : null}
              {current && <span className="relative h-2 w-2 rounded-full bg-slate-900" />}
            </span>
            <div className="-mt-0.5">
              <p className={`text-sm ${current ? "font-semibold text-slate-900" : i <= idx ? "font-medium text-slate-700" : "text-slate-400"}`}>{label}</p>
              {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export const RatingDialog = ({ order, open, onOpenChange, onDone }) => {
  const [stars, setStars] = useState(order.rating || 0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api.rateOrder(order.id, { rating: stars, comment }); toast.success("Thanks for rating"); onOpenChange(false); onDone?.(); }
    catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="rating-modal" className="rounded-2xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">Rate your order</DialogTitle>
          <DialogDescription>How was order #{order.code}?</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} data-testid={`rating-star-${n}`} onClick={() => setStars(n)} aria-label={`${n} stars`}>
              <Star className={`h-8 w-8 transition-colors ${n <= stars ? "fill-slate-900 text-slate-900" : "text-slate-300"}`} />
            </button>
          ))}
        </div>
        <textarea data-testid="rating-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder="Anything we should know? (optional)"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-slate-400 focus:bg-white" />
        <Btn data-testid="rating-submit-btn" disabled={!stars || busy} onClick={submit} className="w-full">{busy ? "Submitting…" : "Submit rating"}</Btn>
      </DialogContent>
    </Dialog>
  );
};

const REASONS = ["Missing item", "Damaged item", "Wrong item", "Store didn't hand over", "Quality issue", "Other"];

const REFUND_TONE = { approved: "bg-emerald-50 text-emerald-800", processed: "bg-emerald-50 text-emerald-800", completed: "bg-emerald-50 text-emerald-800", rejected: "bg-rose-50 text-rose-700", escalated: "bg-amber-50 text-amber-800" };

export const AiOrderStatus = ({ order, onChanged }) => {
  const { refreshWallet } = useShop();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cancellable = ["pending", "placed", "new"].includes(order.status);
  const cancel = async () => {
    setBusy(true);
    try {
      const d = await api.cancelOrder(order.id, { reason: "Cancelled by customer", by: "customer" });
      toast.success(d?.payment_status === "refunded" ? "Order cancelled · refund initiated" : "Order cancelled");
      setConfirmOpen(false);
      await refreshWallet();
      onChanged?.();
    }
    catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <>
      {order.refund && (
        <div data-testid="refund-status" className={`flex items-start gap-2.5 rounded-xl p-3 text-sm ${REFUND_TONE[order.refund.status] || "bg-slate-50 text-slate-700"}`}>
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <div><p className="font-semibold capitalize">Refund {order.refund.status} · ₹{order.refund.amount}</p>{order.refund.note && <p className="mt-0.5 text-xs opacity-90">{order.refund.note}</p>}</div>
        </div>
      )}
      {cancellable && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
        <p data-testid="autocancel-note" className="text-xs text-slate-600">{order.autoCancelAt ? `If the store doesn't accept by ${new Date(order.autoCancelAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}, BlipOut cancels the order and starts the refund automatically.` : "BlipOut automatically cancels unaccepted orders and starts the refund."}</p>
          <Btn data-testid="cancel-order-btn" variant="secondary" disabled={busy} onClick={() => setConfirmOpen(true)} className="h-9"><XCircle className="h-4 w-4" />{busy ? "Cancelling…" : "Cancel order"}</Btn>
        </div>
      )}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent data-testid="cancel-confirm-dialog" className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-tight">Cancel this order?</DialogTitle>
            <DialogDescription>Any refund will depend on the order's eligibility and will be shown after cancellation.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Btn type="button" variant="secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>Keep order</Btn>
            <Btn type="button" data-testid="confirm-cancel-order-btn" disabled={busy} onClick={cancel} className="bg-rose-600 text-white hover:bg-rose-700">{busy ? "Cancelling…" : "Yes, cancel order"}</Btn>
          </div>
        </DialogContent>
      </Dialog>
      {["confirmed", "preparing", "ready_for_pickup", "store_handoff", "out_for_delivery"].includes(order.status) && <p data-testid="cancel-window-note" className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">This order is already in progress. Contact the store or report an issue if it needs to be cancelled.</p>}
    </>
  );
};

const RETURN_REASONS = ["Damaged item", "Wrong item", "Missing item", "Quality issue", "Other"];

export const ReturnRequest = ({ order }) => {
  const [request, setRequest] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  useEffect(() => {
    if (order.status !== "delivered") return undefined;
    let active = true;
    api.returnRequest(order.id)
      .then((result) => { if (active) { setRequest(result); setLoadError(null); } })
      .catch((error) => { if (active) setLoadError(errorMessage(error)); });
    return () => { active = false; };
  }, [order.id, order.status]);
  if (order.status !== "delivered") return null;
  const submit = async () => {
    setBusy(true);
    setSubmitError(null);
    try {
      const result = await api.createReturnRequest(order.id, { reason, details: details.trim() });
      setRequest(result);
      setOpen(false);
      toast.success("Return request sent for review");
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const status = String(request?.status || "").toLowerCase();
  const statusCopy = status === "approved"
    ? "Approved. The refund has been initiated; your payment provider or bank may take time to post it."
    : status === "rejected"
      ? request.admin_note || "This return request was declined after review."
      : status === "pending"
        ? "Your return request is awaiting review. Approval is required before a refund is issued."
        : null;
  return (
    <div data-testid="return-request" className="space-y-2">
      {loadError && <p role="alert" className="text-xs text-red-600">Could not load return status: {loadError}</p>}
      {statusCopy && <div data-testid="return-request-status" className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700"><span className="font-semibold capitalize">Return {status}.</span> {statusCopy}</div>}
      {!request && !loadError && <Btn data-testid="request-return-btn" variant="secondary" onClick={() => setOpen(true)} className="w-full">Request a return</Btn>}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent data-testid="return-request-drawer" side="bottom" className="mx-auto max-w-lg rounded-t-2xl border-slate-200">
          <SheetHeader className="text-left">
            <SheetTitle className="text-lg font-semibold tracking-tight">Request a return</SheetTitle>
            <SheetDescription>Order #{order.code}. Requests are reviewed before any refund is issued.</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <label className="block space-y-1.5 text-sm font-medium text-slate-700" htmlFor={`return-reason-${order.id}`}>
              <span>Reason</span>
              <select id={`return-reason-${order.id}`} data-testid="return-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
                {RETURN_REASONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700" htmlFor={`return-details-${order.id}`}>
              <span>Details (optional)</span>
              <textarea id={`return-details-${order.id}`} data-testid="return-details" value={details} onChange={(event) => setDetails(event.target.value)} rows={3} maxLength={1000} placeholder="Add details that help the store and support team review your request" className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-normal outline-none focus:border-slate-400 focus:bg-white" />
            </label>
            {submitError && <p role="alert" className="text-sm text-red-600">{submitError}</p>}
            <Btn data-testid="submit-return-request-btn" disabled={busy} onClick={submit} className="w-full">{busy ? "Sending request…" : "Send return request"}</Btn>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export const IssueSheet = ({ order, open, onOpenChange, onDone }) => {
  const [result, setResult] = useState(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [text, setText] = useState("");
  const [refund, setRefund] = useState(true);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const d = await api.createOrderTicket(order.id, { category: reason, description: `${text.trim()}${refund ? "\nBuyer requests a refund." : ""}` });
      setResult({ decision: "ticket", ticketNumber: d?.ticket_number, message: d?.ai_triage_summary || "Your order is now protected from settlement while support reviews the issue." });
      setText(""); onDone?.();
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent data-testid="issue-drawer" side="bottom" className="mx-auto max-w-lg rounded-t-2xl border-slate-200">
        <SheetHeader className="text-left">
          <SheetTitle className="text-lg font-semibold tracking-tight">Report an order issue</SheetTitle>
          <SheetDescription>Order #{order.code}</SheetDescription>
        </SheetHeader>
        {result ? (
          <div data-testid="ai-refund-result" className="mt-4 space-y-4">
            <div className={`rounded-xl p-4 ${REFUND_TONE[result.decision] || "bg-slate-50 text-slate-700"}`}>
              <p className="flex items-center gap-2 font-semibold capitalize"><Sparkles className="h-4 w-4" />{result.ticketNumber ? `Ticket ${result.ticketNumber} recorded` : "Sent to the support team for review"}</p>
              {result.message && <p className="mt-1 text-sm">{result.message}</p>}
            </div>
            <Btn data-testid="ai-refund-done" onClick={() => { setResult(null); onOpenChange(false); }} className="w-full">Done</Btn>
          </div>
        ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} data-testid={`issue-reason-${r.toLowerCase().replace(/\s+/g, "-")}`} onClick={() => setReason(r)}
                className={`h-8 rounded-full px-3 text-xs font-medium transition-colors ${reason === r ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-600 hover:border-slate-300"}`}>{r}</button>
            ))}
          </div>
          <textarea data-testid="issue-description" value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Tell us what happened"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-slate-400 focus:bg-white" />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox data-testid="issue-refund-checkbox" checked={refund} onCheckedChange={(v) => setRefund(!!v)} /> Request a refund
          </label>
          <Btn data-testid="issue-submit-btn" disabled={busy || text.trim().length < 10} onClick={submit} className="w-full">{busy ? "Sending securely…" : "Submit issue"}</Btn>
          <p className="text-center text-[11px] text-slate-400">Refund requests are reviewed by the support team. BlipOut does not verify store-managed delivery.</p>
        </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
