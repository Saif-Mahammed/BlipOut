import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { api, asList, errorMessage } from "@/lib/api";
import { toSettlement, toDispute, inr } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Badge, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { Panel, ListSkeleton, when } from "@/components/Dash";

const PAY_TONE = { paid: "emerald", settled: "emerald", pending: "amber", processing: "amber", failed: "rose" };
const RET_TONE = { open: "amber", opened: "amber", under_review: "amber", pending: "amber", resolved: "emerald", resolved_for_user: "emerald", resolved_for_store: "emerald", refunded: "emerald", rejected: "rose" };

const Body = ({ q, empty, children }) =>
  q.loading ? <ListSkeleton h="h-14" /> : q.error ? <div className="p-4"><ErrorState message={q.error} onRetry={q.reload} /></div>
    : !q.data?.length ? <div className="p-4"><EmptyState title={empty} /></div> : children;

export default function Settlements({ storeId }) {
  const payouts = useLoad(() => api.settlements(storeId).then((d) => asList(d, "settlements", "payouts").map(toSettlement)), [storeId], !!storeId);
  const returns = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes").map((r) => ({ ...toDispute(r), raw: r }))), [storeId], !!storeId, 15000);
  const [busyId, setBusyId] = useState(null);

  const handleSellerAction = async (d, action) => {
    setBusyId(d.id);
    try {
      const summary =
        action === "resolve_refund"
          ? "Store approved customer refund."
          : action === "resolve_replacement"
            ? "Store resolved the issue directly with customer."
            : "Store escalated dispute to BlipOut support.";
      await api.sellerResolveDispute(d.id, { action, resolutionSummary: summary });
      toast.success(action === "escalate" ? "Escalated to BlipOut Telegram support" : "Dispute resolved");
      await returns.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel testid="payouts-panel" title="Payouts">
        <Body q={payouts} empty="No payouts yet">
          <ul className="divide-y divide-slate-100">
            {payouts.data?.map((s) => (
              <li key={s.id} data-testid={`payout-${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">{s.period ? when(s.period) : "Payout"}</p>
                  {s.orders != null && <p className="text-xs text-slate-500">{s.orders} orders</p>}
                </div>
                <div className="flex items-center gap-3"><Badge tone={PAY_TONE[s.status] || "slate"}>{s.status}</Badge><span className="text-sm font-semibold tabular-nums text-slate-900">{inr(s.amount)}</span></div>
              </li>
            ))}
          </ul>
        </Body>
      </Panel>
      <Panel testid="returns-panel" title="Disputes & Return Requests">
        <Body q={returns} empty="No disputes or return requests">
          <ul className="divide-y divide-[#EDE6DA]">
            {returns.data?.map((d) => {
              const raw = d.raw || {};
              const isOpen = ["open", "opened"].includes(d.status);
              const qa = Array.isArray(raw.ai_questions_json) ? raw.ai_questions_json : [];
              return (
                <li key={d.id} data-testid={`return-${d.id}`} className="space-y-2.5 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1C1915]">{d.reason}</span>
                    <Badge tone={RET_TONE[d.status] || "slate"}>{String(d.status || "").replaceAll("_", " ")}</Badge>
                    {isOpen && raw.seller_deadline_at && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                        Resolve by {new Date(raw.seller_deadline_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                      </span>
                    )}
                  </div>
                  {d.description && <p className="text-sm text-[#5C544B]">{d.description}</p>}
                  {raw.ai_call_summary && (
                    <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-xs text-[#1C1915]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#7C5E3C]"><Sparkles className="h-3 w-3" />AI Call Summary: </span>
                      {raw.ai_call_summary}
                    </div>
                  )}
                  {qa.length > 0 && (
                    <div className="space-y-1 rounded-xl border border-[#EDE6DA] bg-white p-2.5 text-xs text-[#5C544B]">
                      {qa.map((item, idx) => (
                        <p key={idx}><strong className="text-[#1C1915]">{item.question}</strong> {item.answer}</p>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-400">{when(d.createdAt)}{d.customer && ` · ${d.customer}`}</p>
                  {isOpen && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_refund")} className="h-9 bg-emerald-700 text-white hover:bg-emerald-800">
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Approve Refund
                      </Btn>
                      <Btn disabled={busyId === d.id} onClick={() => handleSellerAction(d, "resolve_replacement")} className="h-9 bg-[#1C1915] text-white hover:bg-[#332D26]">
                        Resolve Directly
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
    </div>
  );
}
