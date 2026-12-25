import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Landmark, RefreshCw, Sparkles } from "lucide-react";
import { api, asList, errorMessage, API_BASE } from "@/lib/api";
import { toDispute, inr } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Badge, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { Panel, ListSkeleton } from "@/components/Dash";
import WalletWithdrawPanel from "@/components/WalletWithdrawPanel";

const RET_TONE = { open: "amber", opened: "amber", under_review: "amber", pending: "amber", resolved: "emerald", resolved_for_user: "emerald", resolved_for_store: "emerald", refunded: "emerald", rejected: "rose" };
const TERMINAL_DISPUTE_STATUSES = new Set(["resolved", "resolved_for_user", "resolved_for_store", "rejected", "refunded"]);

const Body = ({ q, empty, children }) =>
  q.loading ? <ListSkeleton h="h-14" /> : q.error ? <div className="p-4"><ErrorState message={q.error} onRetry={q.reload} /></div>
    : !q.data?.length ? <div className="p-4"><EmptyState title={empty} /></div> : children;

export default function Settlements({ storeId }) {
  const payoutSetup = useLoad(() => api.settlements(storeId), [storeId], !!storeId);
  const returns = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes").map((r) => ({ ...toDispute(r), raw: r }))), [storeId], !!storeId, 15000);
  const [busyId, setBusyId] = useState(null);
  const [refundDrafts, setRefundDrafts] = useState({});
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutForm, setPayoutForm] = useState({
    payoutAccountName: "",
    payoutUpiId: "",
    bankAccountNumber: "",
    ifsc: "",
    razorpayRouteAccountId: "",
  });

  useEffect(() => {
    const d = payoutSetup.data;
    if (!d) return;
    setPayoutForm((prev) => ({
      payoutAccountName: d.payoutAccountName || prev.payoutAccountName || "",
      payoutUpiId: d.payoutUpiId || prev.payoutUpiId || "",
      bankAccountNumber: prev.bankAccountNumber || "",
      ifsc: prev.ifsc || "",
      razorpayRouteAccountId: d.razorpayRouteAccountId || prev.razorpayRouteAccountId || "",
    }));
  }, [payoutSetup.data]);

  const savePayout = async (e) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      await api.saveStorePayoutSetup(storeId, payoutForm);
      toast.success("Bank & UPI payout details saved!");
      await payoutSetup.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingPayout(false);
    }
  };

  const handleSellerAction = async (d, action) => {
    const raw = d.raw || {};
    const orderTotal = Number(raw.grand_total || 0);
    const draftAmt = refundDrafts[d.id] !== undefined ? Number(refundDrafts[d.id]) : orderTotal;

    setBusyId(d.id);
    try {
      const summary =
        action === "resolve_refund"
          ? `Store approved automatic refund of ₹${draftAmt || orderTotal}.`
          : action === "resolve_replacement"
            ? "Store approved and dispatched a replacement order."
            : "Store escalated dispute to BlipOut support.";
      await api.sellerResolveDispute(d.id, {
        action,
        refundAmount: action === "resolve_refund" ? Math.max(0, draftAmt) : 0,
        resolutionSummary: summary,
      });
      toast.success(
        action === "resolve_refund"
          ? "Automatic refund processed!"
          : action === "resolve_replacement"
            ? "Replacement arranged & customer notified!"
            : "Escalated to BlipOut Telegram support",
      );
      await returns.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Panel
        testid="returns-panel"
        title="Disputes & Return Requests"
        meta={`${(returns.data || []).filter((d) => !TERMINAL_DISPUTE_STATUSES.has(d.status)).length} open`}
        right={
          <button type="button" onClick={() => returns.reload()} className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 text-xs font-medium text-[#22252A]">
            <RefreshCw className="h-3.5 w-3.5" />Refresh
          </button>
        }
      >
        <Body q={returns} empty="No disputes or return requests">
          <ul className="divide-y divide-[#CFD6D4]">
            {returns.data?.map((d) => {
              const raw = d.raw || {};
              const isOpen = !TERMINAL_DISPUTE_STATUSES.has(d.status);
              const qa = Array.isArray(raw.ai_questions_json) ? raw.ai_questions_json : [];
              const orderTotal = Number(raw.grand_total || 0);
              const refundVal = refundDrafts[d.id] !== undefined ? refundDrafts[d.id] : (orderTotal > 0 ? String(orderTotal) : "");

              return (
                <li key={d.id} data-testid={`return-${d.id}`} className="space-y-3 px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#22252A]">
                        {raw.order_number ? `Order #${raw.order_number}` : "Order Dispute"} · {d.reason}
                      </span>
                      <Badge tone={RET_TONE[d.status] || "slate"}>{String(d.status || "").replaceAll("_", " ")}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {orderTotal > 0 && (
                        <span className="rounded-full bg-[#E8ECEB] px-2.5 py-0.5 text-xs font-semibold text-[#22252A] ring-1 ring-[#CFD6D4]">
                          {inr(orderTotal)} · {raw.payment_status || "order"}
                        </span>
                      )}
                      {isOpen && raw.seller_deadline_at && (
                        <span className="rounded-full bg-[#FDF3DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A4E00] ring-1 ring-[#F0CE86]">
                          Resolve by {new Date(raw.seller_deadline_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                  </div>

                  {d.description && <p className="text-sm text-[#4E5659]">{d.description}</p>}

                  {Array.isArray(raw.affected_items_json) && raw.affected_items_json.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {raw.affected_items_json.map((item, i) => (
                        <span key={i} className="rounded-full bg-[#E8ECEB] px-2.5 py-0.5 text-xs font-medium text-[#22252A] ring-1 ring-[#CFD6D4]">
                          {item}
                        </span>
                      ))}
                    </div>
                  )}

                  {Array.isArray(raw.evidence_json) && raw.evidence_json.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {raw.evidence_json.map((ev, i) => {
                        const src = String(ev.url || "").startsWith("http") ? ev.url : `${API_BASE}${ev.url}`;
                        return ev.kind === "video" ? (
                          <video key={i} src={src} controls className="h-24 w-36 rounded-xl border border-[#CFD6D4] bg-black object-cover" />
                        ) : (
                          <a key={i} href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt="Dispute evidence" className="h-20 w-20 rounded-xl border border-[#CFD6D4] object-cover" />
                          </a>
                        );
                      })}
                    </div>
                  )}

                  {raw.ai_call_summary && (
                    <div className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3 text-xs text-[#22252A]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#4E5659]"><Sparkles className="h-3.5 w-3.5" />Aria Call Summary: </span>
                      {raw.ai_call_summary}
                    </div>
                  )}

                  {qa.length > 0 && (
                    <div className="grid gap-1.5 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-3 text-xs text-[#4E5659] sm:grid-cols-2">
                      {qa.map((item, idx) => (
                        <p key={idx}><strong className="text-[#22252A]">{item.question}</strong> {item.answer}</p>
                      ))}
                    </div>
                  )}

                  {raw.resolution_summary && !isOpen && (
                    <p className="rounded-xl bg-[#E8ECEB] px-3 py-2 text-xs font-medium text-emerald-800">
                      Resolution: {raw.resolution_summary}
                    </p>
                  )}

                  <p className="text-xs text-slate-400">
                    {d.createdAt ? new Date(d.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""}{(raw.customer_name || d.customer) && ` · ${raw.customer_name || d.customer}`}
                  </p>

                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3">
                      {orderTotal > 0 && (
                        <label className="flex items-center gap-1.5 text-xs font-medium text-[#4E5659]">
                          <span>Refund ₹</span>
                          <input
                            type="number"
                            min="1"
                            max={orderTotal}
                            value={refundVal}
                            onChange={(e) => setRefundDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))}
                            className="h-9 w-24 rounded-lg border border-[#BCC5C2] bg-[#F7F8F7] px-2.5 text-xs font-semibold text-[#22252A] outline-none"
                          />
                        </label>
                      )}
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_refund")} className="h-9 bg-emerald-700 text-[#F7F8F7] hover:bg-emerald-800">
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Auto-Refund
                      </Btn>
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_replacement")} className="h-9 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A]">
                        Send Replacement
                      </Btn>
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => handleSellerAction(d, "escalate")}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-300 bg-[#FDF3DC] px-3 text-xs font-semibold text-[#573700] hover:bg-[#F9E5B5]"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />Escalate to BlipOut
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Body>
      </Panel>

      <WalletWithdrawPanel title="Store Wallet & Bank Withdrawals" />

      <Panel
        testid="payouts-panel"
        title={<span className="flex items-center gap-2"><Landmark className="h-4 w-4 text-[#4E5659]" />Bank &amp; UPI Payout Setup</span>}
        meta={payoutSetup.data?.payoutSetupStatus === "active" ? "Route Active" : "Save details for payouts"}
      >
        <form onSubmit={savePayout} className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
          {payoutSetup.data && (payoutSetup.data.payoutBankAccountLast4 || payoutSetup.data.payoutUpiId) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/80 px-3 py-2 text-xs text-emerald-900 sm:col-span-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E7D4F]" />
              <span>
                Saved:
                {payoutSetup.data.payoutAccountName ? ` ${payoutSetup.data.payoutAccountName}` : ""}
                {payoutSetup.data.payoutUpiId ? ` · UPI ${payoutSetup.data.payoutUpiId}` : ""}
                {payoutSetup.data.payoutBankAccountLast4 ? ` · Bank ••••${payoutSetup.data.payoutBankAccountLast4}` : ""}
                {payoutSetup.data.payoutIfscLast4 ? ` (IFSC ••••${payoutSetup.data.payoutIfscLast4})` : ""}
              </span>
            </div>
          )}
          <input
            type="text"
            value={payoutForm.payoutAccountName}
            onChange={(e) => setPayoutForm((f) => ({ ...f, payoutAccountName: e.target.value }))}
            placeholder="Account Holder Name"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <input
            type="text"
            value={payoutForm.payoutUpiId}
            onChange={(e) => setPayoutForm((f) => ({ ...f, payoutUpiId: e.target.value }))}
            placeholder="UPI ID (e.g. yourstore@ybl)"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <input
            type="text"
            value={payoutForm.bankAccountNumber}
            onChange={(e) => setPayoutForm((f) => ({ ...f, bankAccountNumber: e.target.value }))}
            placeholder="Bank Account Number"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <input
            type="text"
            value={payoutForm.ifsc}
            onChange={(e) => setPayoutForm((f) => ({ ...f, ifsc: e.target.value.toUpperCase() }))}
            placeholder="IFSC Code (e.g. HDFC0001234)"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <input
            type="text"
            value={payoutForm.razorpayRouteAccountId}
            onChange={(e) => setPayoutForm((f) => ({ ...f, razorpayRouteAccountId: e.target.value }))}
            placeholder="Razorpay Linked Account ID (optional, acc_...)"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A] sm:col-span-2"
          />
          <Btn type="submit" disabled={savingPayout} className="h-11 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A] sm:col-span-2">
            {savingPayout ? "Saving…" : "Save Bank & UPI Payout Details"}
          </Btn>
        </form>
      </Panel>
    </div>
  );
}
