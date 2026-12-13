import { useState } from "react";
import { toast } from "sonner";
import { MessageCircleQuestion, Send, CheckCircle2, Clock } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Panel, when } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

export default function StoreMessages({ storeId, inquiries }) {
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const rows = inquiries.data || [];

  const sendReply = async (inq) => {
    const reply = String(drafts[inq.id] || "").trim();
    if (reply.length < 2 || busyId) return;
    setBusyId(inq.id);
    try {
      await api.replyStoreInquiry(storeId, inq.id, reply);
      toast.success("Reply sent to customer");
      setDrafts((d) => ({ ...d, [inq.id]: "" }));
      inquiries.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusyId(null);
  };

  return (
    <Panel
      title={<span className="flex items-center gap-2"><MessageCircleQuestion className="h-4 w-4 text-indigo-600" />Customer Messages &amp; Questions</span>}
      meta={`${rows.filter((r) => !r.seller_reply).length} awaiting reply`}
      testid="store-messages-panel"
    >
      {inquiries.error ? (
        <div className="p-4"><ErrorState message={inquiries.error} onRetry={inquiries.reload} /></div>
      ) : !rows.length ? (
        <div className="p-4">
          <EmptyState
            title="No customer messages yet"
            text="When a customer asks a question or requests a Today's Special from your store page, it appears here."
          />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((inq) => {
            const replied = Boolean(inq.seller_reply);
            return (
              <li key={inq.id} data-testid={`store-inquiry-${inq.id}`} className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{inq.buyer_name || "Customer"}</span>
                    {inq.buyer_phone && <span className="text-xs text-slate-500">· {inq.buyer_phone}</span>}
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${replied ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}>
                      {replied ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {replied ? "Replied" : "Needs your reply"}
                    </span>
                  </div>
                  {inq.created_at && <span className="text-xs text-slate-400">{when(inq.created_at)}</span>}
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Customer asked</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">{inq.question}</p>
                </div>

                {inq.ai_reply && !replied && (
                  <p className="text-xs text-slate-500">Auto-reply shown to buyer: {inq.ai_reply}</p>
                )}

                {replied ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Your reply</p>
                    <p className="mt-1 text-sm text-slate-800">{inq.seller_reply}</p>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => { e.preventDefault(); sendReply(inq); }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      data-testid={`inquiry-reply-input-${inq.id}`}
                      value={drafts[inq.id] || ""}
                      onChange={(e) => setDrafts((d) => ({ ...d, [inq.id]: e.target.value }))}
                      placeholder="Reply to customer (e.g. Yes, fresh stock available now)…"
                      className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900"
                    />
                    <Btn
                      type="submit"
                      data-testid={`inquiry-reply-send-${inq.id}`}
                      disabled={busyId === inq.id || (drafts[inq.id] || "").trim().length < 2}
                      className="h-11 shrink-0 px-4"
                    >
                      <Send className="h-4 w-4" />
                      {busyId === inq.id ? "Sending…" : "Send reply"}
                    </Btn>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
