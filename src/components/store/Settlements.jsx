import { api, asList } from "@/lib/api";
import { toSettlement, toDispute, inr } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Badge, EmptyState, ErrorState } from "@/components/Primitives";
import { Panel, ListSkeleton, when } from "@/components/Dash";

const PAY_TONE = { paid: "emerald", settled: "emerald", pending: "amber", processing: "amber", failed: "rose" };
const RET_TONE = { open: "amber", pending: "amber", resolved: "emerald", refunded: "emerald", rejected: "rose" };

const Body = ({ q, empty, children }) =>
  q.loading ? <ListSkeleton h="h-14" /> : q.error ? <div className="p-4"><ErrorState message={q.error} onRetry={q.reload} /></div>
    : !q.data?.length ? <div className="p-4"><EmptyState title={empty} /></div> : children;

export default function Settlements({ storeId }) {
  const payouts = useLoad(() => api.settlements(storeId).then((d) => asList(d, "settlements", "payouts").map(toSettlement)), [storeId], !!storeId);
  const returns = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes").map(toDispute)), [storeId], !!storeId);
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
      <Panel testid="returns-panel" title="Return requests">
        <Body q={returns} empty="No return requests">
          <ul className="divide-y divide-slate-100">
            {returns.data?.map((d) => (
              <li key={d.id} data-testid={`return-${d.id}`} className="space-y-1 px-5 py-3.5">
                <div className="flex items-center gap-2"><span className="text-sm font-medium text-slate-900">{d.reason}</span><Badge tone={RET_TONE[d.status] || "slate"}>{d.status}</Badge>{d.refundRequested && <Badge tone="rose">Refund requested</Badge>}</div>
                {d.description && <p className="text-sm text-slate-600">{d.description}</p>}
                <p className="text-xs text-slate-400">{when(d.createdAt)}{d.customer && ` · ${d.customer}`}</p>
              </li>
            ))}
          </ul>
        </Body>
      </Panel>
    </div>
  );
}
