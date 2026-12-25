import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, MessageSquare, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Btn } from "@/components/Primitives";
import { Skeleton } from "@/components/ui/skeleton";

const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const STATUS_TABS = [
  ["all", "All"],
  ["open", "Open"],
  ["under_review", "Under review"],
  ["resolved", "Resolved"],
];

function statusBucket(status = "") {
  const s = String(status).toLowerCase();
  if (s === "open" || s === "opened") return "open";
  if (s === "under_review") return "under_review";
  return "resolved";
}

function statusPill(status = "") {
  const b = statusBucket(status);
  if (b === "open") return "bg-[#FBECEF] text-[#B4233C] ring-1 ring-[#E8B8C0]";
  if (b === "under_review") return "bg-[#FDF3DC] text-[#7A4E00] ring-1 ring-[#F0CE86]";
  return "bg-[#E8ECEB] text-[#2E7D4F] ring-1 ring-[#B7D4C3]";
}

export default function AdminDisputesPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [refundInputs, setRefundInputs] = useState({});
  const [noteInputs, setNoteInputs] = useState({});
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.adminDisputes();
      const rows = Array.isArray(res) ? res : res?.data || [];
      setItems(rows);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const counts = {
    all: items.length,
    open: items.filter((d) => statusBucket(d.status) === "open").length,
    under_review: items.filter((d) => statusBucket(d.status) === "under_review").length,
    resolved: items.filter((d) => statusBucket(d.status) === "resolved").length,
  };

  const visible = tab === "all" ? items : items.filter((d) => statusBucket(d.status) === tab);

  const maxRefundableFor = (d) => {
    const grand = Number(d.grand_total || 0);
    const fees = Number(d.convenience_fee || 0) + Number(d.platform_fee || 0);
    return Math.max(0, Math.round((grand - fees) * 100) / 100);
  };

  const resolve = async (d, { status, refundAmount, defaultNote }) => {
    const note = String(noteInputs[d.id] || defaultNote).trim();
    if (note.length < 5) {
      toast.error("Add a short resolution note (at least 5 characters).");
      return;
    }
    setBusyId(d.id);
    try {
      await api.resolveDispute(d.id, {
        status,
        refundAmount: Number(refundAmount || 0),
        resolutionSummary: note,
        adminNotes: note,
      });
      toast.success(
        refundAmount > 0
          ? `Dispute resolved · ${money(refundAmount)} refunded`
          : "Dispute resolved",
      );
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      data-testid="admin-disputes-panel"
      className="mt-5 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFD6D4] px-5 py-4 sm:px-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#22252A]">
            <ShieldCheck className="h-5 w-5 text-[#C98200]" />
            Disputes &amp; AI Moderation
          </h2>
          <p className="mt-0.5 text-xs text-[#6D7578]">
            Issue full, half, or custom refunds. Remaining seller payout goes to the store automatically; BlipOut keeps its platform fee.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#BCC5C2] bg-[#E8ECEB] px-3.5 text-xs font-semibold text-[#22252A] hover:bg-[#D6DDDB]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#CFD6D4] px-5 py-3 sm:px-6">
        {STATUS_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === key
                ? "bg-[#22252A] text-[#F7F8F7]"
                : "border border-[#CFD6D4] bg-[#E8ECEB] text-[#4E5659] hover:text-[#22252A]"
            }`}
          >
            {label} <span className="ml-1 opacity-75">({counts[key]})</span>
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:mx-6">
          {error}
        </div>
      )}

      {loading && !items.length ? (
        <div className="space-y-3 p-6">
          <Skeleton className="h-24 rounded-xl bg-slate-200/60" />
          <Skeleton className="h-24 rounded-xl bg-slate-200/60" />
        </div>
      ) : visible.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-[#6D7578]">
          No disputes in this view.
        </p>
      ) : (
        <div className="divide-y divide-[#CFD6D4]">
          {visible.map((d) => {
            const expanded = selectedId === d.id || statusBucket(d.status) !== "resolved";
            const resolved = statusBucket(d.status) === "resolved";
            const maxRefund = maxRefundableFor(d);
            const halfRefund = Math.round((maxRefund / 2) * 100) / 100;
            const feeKept = Math.round((Number(d.convenience_fee || 0) + Number(d.platform_fee || 0)) * 100) / 100;
            const rawInput = refundInputs[d.id] ?? String(halfRefund);
            const parsedInput = Math.min(maxRefund, Math.max(0, Number(rawInput) || 0));
            const storeRemainder = Math.round(Math.max(0, Number(d.store_payout_amount || maxRefund) - parsedInput) * 100) / 100;
            const evidence = Array.isArray(d.evidence_json) ? d.evidence_json : [];
            const affected = Array.isArray(d.affected_items_json) ? d.affected_items_json : [];
            const transcript = Array.isArray(d.ai_call_transcript_json) ? d.ai_call_transcript_json : [];

            return (
              <div key={d.id} className="p-5 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase ${statusPill(d.status)}`}>
                        {String(d.status || "").replace(/_/g, " ")}
                      </span>
                      <span className="font-mono text-xs text-[#6D7578]">#{d.order_number || String(d.order_id || "").slice(0, 8)}</span>
                      <span className="text-xs font-semibold text-[#22252A]">{d.store_name || "Store"}</span>
                      <span className="text-xs text-[#6D7578]">· Buyer: {d.customer_name || "Customer"}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-[#22252A]">{d.description}</p>
                    <p className="mt-1 text-[11px] text-[#6D7578]">
                      Type: {d.dispute_type || "order_issue"} · Order {money(d.grand_total)} · Fee kept {money(feeKept)} ·{" "}
                      {d.created_at ? new Date(d.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(selectedId === d.id ? null : d.id)}
                    className="rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-3 py-1.5 text-xs font-semibold text-[#22252A] hover:bg-[#D6DDDB]"
                  >
                    {expanded ? "Hide" : "Review"}
                  </button>
                </div>

                {expanded && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/60 p-4">
                    {affected.length > 0 && (
                      <p className="text-xs text-[#353B3E]">
                        <span className="font-semibold">Affected items:</span> {affected.join(", ")}
                      </p>
                    )}

                    {d.ai_call_summary && (
                      <div className="rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-3 py-2 text-xs text-[#573700]">
                        <span className="font-semibold">AI Call Summary:</span> {d.ai_call_summary}
                      </div>
                    )}

                    {transcript.length > 0 && (
                      <details className="rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-3 py-2 text-xs">
                        <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-[#353B3E]">
                          <MessageSquare className="h-3.5 w-3.5" /> View AI call transcript ({transcript.length} turns)
                        </summary>
                        <div className="mt-2 space-y-1.5 border-t border-[#E8ECEB] pt-2">
                          {transcript.map((m, idx) => (
                            <p key={idx} className="text-[#4E5659]">
                              <span className="font-semibold capitalize text-[#22252A]">{m.role}:</span> {m.text}
                            </p>
                          ))}
                        </div>
                      </details>
                    )}

                    {evidence.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {evidence.map((ev, idx) => (
                          <a
                            key={idx}
                            href={ev.url}
                            target="_blank"
                            rel="noreferrer"
                            className="overflow-hidden rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#22252A] hover:border-[#E59500]"
                          >
                            Evidence #{idx + 1} ({ev.kind || "file"})
                          </a>
                        ))}
                      </div>
                    )}

                    {resolved ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#F7F8F7] px-3 py-2 text-xs text-[#353B3E]">
                        <CheckCircle2 className="h-4 w-4 text-[#2E7D4F]" />
                        <span>
                          Resolved {d.refund_amount > 0 ? `· Refunded ${money(d.refund_amount)}` : "· No refund"} · {d.resolution_summary || d.admin_notes || "Closed"}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-3 border-t border-[#CFD6D4] pt-3">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <div className="rounded-lg bg-[#F7F8F7] p-2.5 text-xs">
                            <p className="text-[#6D7578]">Buyer refund</p>
                            <p className="mt-0.5 font-display text-base font-bold text-[#B4233C]">{money(parsedInput)}</p>
                          </div>
                          <div className="rounded-lg bg-[#F7F8F7] p-2.5 text-xs">
                            <p className="text-[#6D7578]">Store remainder</p>
                            <p className="mt-0.5 font-display text-base font-bold text-[#2E7D4F]">{money(storeRemainder)}</p>
                          </div>
                          <div className="rounded-lg bg-[#F7F8F7] p-2.5 text-xs">
                            <p className="text-[#6D7578]">BlipOut fee kept</p>
                            <p className="mt-0.5 font-display text-base font-bold text-[#C98200]">{money(feeKept)}</p>
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-semibold text-[#4E5659]">Custom refund amount (max {money(maxRefund)})</span>
                            <input
                              type="number"
                              min="0"
                              max={maxRefund}
                              step="0.01"
                              value={rawInput}
                              onChange={(e) => setRefundInputs((s) => ({ ...s, [d.id]: e.target.value }))}
                              className="h-10 w-full rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#E59500]"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-semibold text-[#4E5659]">Resolution note (sent to buyer &amp; store)</span>
                            <input
                              type="text"
                              value={noteInputs[d.id] || ""}
                              onChange={(e) => setNoteInputs((s) => ({ ...s, [d.id]: e.target.value }))}
                              placeholder="Reason for refund / release…"
                              className="h-10 w-full rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#E59500]"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Btn
                            disabled={busyId === d.id || maxRefund <= 0}
                            onClick={() => resolve(d, {
                              status: "resolved_for_user",
                              refundAmount: maxRefund,
                              defaultNote: `Full refund of ${money(maxRefund)} issued (platform fee retained).`,
                            })}
                            className="h-10 text-xs"
                          >
                            <AlertCircle className="h-3.5 w-3.5" /> Full Refund ({money(maxRefund)})
                          </Btn>
                          <Btn
                            variant="secondary"
                            disabled={busyId === d.id || halfRefund <= 0}
                            onClick={() => resolve(d, {
                              status: "resolved_for_user",
                              refundAmount: halfRefund,
                              defaultNote: `Half refund of ${money(halfRefund)} issued; remainder released to store.`,
                            })}
                            className="h-10 text-xs"
                          >
                            Half Refund ({money(halfRefund)})
                          </Btn>
                          <Btn
                            variant="secondary"
                            disabled={busyId === d.id || parsedInput <= 0}
                            onClick={() => resolve(d, {
                              status: "resolved_for_user",
                              refundAmount: parsedInput,
                              defaultNote: `Partial refund of ${money(parsedInput)} issued; remainder released to store.`,
                            })}
                            className="h-10 text-xs"
                          >
                            Apply Custom ({money(parsedInput)})
                          </Btn>
                          <Btn
                            variant="secondary"
                            disabled={busyId === d.id}
                            onClick={() => resolve(d, {
                              status: "resolved_for_store",
                              refundAmount: 0,
                              defaultNote: "Dispute closed in store's favor; payout released to store.",
                            })}
                            className="h-10 text-xs"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Release to Store
                          </Btn>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
