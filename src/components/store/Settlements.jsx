import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, RefreshCw, Sparkles, Wallet } from "lucide-react";
import { api, asList, errorMessage, API_BASE } from "@/lib/api";
import { toSettlement, toDispute, inr } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Badge, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { Panel, ListSkeleton, when } from "@/components/Dash";

const PAY_TONE = { paid: "emerald", settled: "emerald", pending: "amber", processing: "amber", failed: "rose" };
const RET_TONE = { open: "amber", opened: "amber", under_review: "amber", pending: "amber", resolved: "emerald", resolved_for_user: "emerald", resolved_for_store: "emerald", refunded: "emerald", rejected: "rose" };
const TERMINAL_DISPUTE_STATUSES = new Set(["resolved", "resolved_for_user", "resolved_for_store", "rejected", "refunded"]);

const Body = ({ q, empty, children }) =>
  q.loading ? <ListSkeleton h="h-14" /> : q.error ? <div className="p-4"><ErrorState message={q.error} onRetry={q.reload} /></div>
    : !q.data?.length ? <div className="p-4"><EmptyState title={empty} /></div> : children;

export default function Settlements({ storeId }) {
  const payouts = useLoad(() => api.settlements(storeId).then((d) => asList(d, "settlements", "payouts").map(toSettlement)), [storeId], !!storeId);
  const returns = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes").map((r) => ({ ...toDispute(r), raw: r }))), [storeId], !!storeId, 15000);
  const [busyId, setBusyId] = useState(null);
  const [refundDrafts, setRefundDrafts] = useState({});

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
          <button type="button" onClick={() => returns.reload()} className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 text-xs font-medium text-[#1C1915]">
            <RefreshCw className="h-3.5 w-3.5" />Refresh
          </button>
        }
      >
        <Body q={returns} empty="No disputes or return requests">
          <ul className="divide-y divide-[#EDE6DA]">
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
                      <span className="text-sm font-semibold text-[#1C1915]">
                        {raw.order_number ? `Order #${raw.order_number}` : "Order Dispute"} · {d.reason}
                      </span>
                      <Badge tone={RET_TONE[d.status] || "slate"}>{String(d.status || "").replaceAll("_", " ")}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {orderTotal > 0 && (
                        <span className="rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-xs font-semibold text-[#1C1915] ring-1 ring-[#E5DDD0]">
                          {inr(orderTotal)} · {raw.payment_status || "order"}
                        </span>
                      )}
                      {isOpen && raw.seller_deadline_at && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          Resolve by {new Date(raw.seller_deadline_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                  </div>

                  {d.description && <p className="text-sm text-[#5C544B]">{d.description}</p>}

                  {Array.isArray(raw.affected_items_json) && raw.affected_items_json.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {raw.affected_items_json.map((item, i) => (
                        <span key={i} className="rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-xs font-medium text-[#1C1915] ring-1 ring-[#E5DDD0]">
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
                          <video key={i} src={src} controls className="h-24 w-36 rounded-xl border border-[#E5DDD0] bg-black object-cover" />
                        ) : (
                          <a key={i} href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt="Dispute evidence" className="h-20 w-20 rounded-xl border border-[#E5DDD0] object-cover" />
                          </a>
                        );
                      })}
                    </div>
                  )}

                  {raw.ai_call_summary && (
                    <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 text-xs text-[#1C1915]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#7C5E3C]"><Sparkles className="h-3.5 w-3.5" />Aria Call Summary: </span>
                      {raw.ai_call_summary}
                    </div>
                  )}

                  {qa.length > 0 && (
                    <div className="grid gap-1.5 rounded-xl border border-[#EDE6DA] bg-white p-3 text-xs text-[#5C544B] sm:grid-cols-2">
                      {qa.map((item, idx) => (
                        <p key={idx}><strong className="text-[#1C1915]">{item.question}</strong> {item.answer}</p>
                      ))}
                    </div>
                  )}

                  {raw.resolution_summary && !isOpen && (
                    <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      Resolution: {raw.resolution_summary}
                    </p>
                  )}

                  <p className="text-xs text-slate-400">
                    {when(d.createdAt)}{(raw.customer_name || d.customer) && ` · ${raw.customer_name || d.customer}`}
                  </p>

                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EDE6DA] bg-[#FAF7F2] p-3">
                      {orderTotal > 0 && (
                        <label className="flex items-center gap-1.5 text-xs font-medium text-[#5C544B]">
                          <span>Refund ₹</span>
                          <input
                            type="number"
                            min="1"
                            max={orderTotal}
                            value={refundVal}
                            onChange={(e) => setRefundDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))}
                            className="h-9 w-24 rounded-lg border border-[#D8CBB8] bg-white px-2.5 text-xs font-semibold text-[#1C1915] outline-none"
                          />
                        </label>
                      )}
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_refund")} className="h-9 bg-emerald-700 text-white hover:bg-emerald-800">
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Auto-Refund
                      </Btn>
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_replacement")} className="h-9 bg-[#1C1915] text-white hover:bg-[#332D26]">
                        Send Replacement
                      </Btn>
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => handleSellerAction(d, "escalate")}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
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

      <Panel testid="payouts-panel" title={<span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-[#7C5E3C]" />Payouts &amp; Settlements</span>}>
        <Body q={payouts} empty="No payouts yet">
          <ul className="divide-y divide-[#EDE6DA]">
            {payouts.data?.map((s) => (
              <li key={s.id} data-testid={`payout-${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-[#1C1915]">{s.period ? when(s.period) : "Payout"}</p>
                  {s.orders != null && <p className="text-xs text-[#5C544B]">{s.orders} orders</p>}
                </div>
                <div className="flex items-center gap-3"><Badge tone={PAY_TONE[s.status] || "slate"}>{s.status}</Badge><span className="text-sm font-semibold tabular-nums text-[#1C1915]">{inr(s.amount)}</span></div>
              </li>
            ))}
          </ul>
        </Body>
      </Panel>
    </div>
  );
}
