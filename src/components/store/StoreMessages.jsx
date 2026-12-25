import { useState } from "react";
import { toast } from "sonner";
import { MessageCircleQuestion, MessageSquare, Send, CheckCircle2, Clock } from "lucide-react";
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
    <div className="space-y-4">
      <Panel
        title={<span className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-[#4E5659]" />Customer Communication Policy</span>}
        meta="Direct chat & calling disabled"
      >
        <div className="px-5 py-4 text-xs leading-5 text-[#6D7578]">
          For buyer safety, direct store-to-customer chat and outbound customer calling are disabled. Reply to stock questions through <strong className="text-[#22252A]">Aria Relay</strong> below, and use the <strong className="text-[#22252A]">Dialer</strong> only to call your assigned delivery partners.
        </div>
      </Panel>

      <Panel
      title={<span className="flex items-center gap-2"><MessageCircleQuestion className="h-4 w-4 text-[#4E5659]" />Customer Messages</span>}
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
        <div className="space-y-3 p-4 sm:p-5">
          {rows.map((inq) => {
            const replied = Boolean(inq.seller_reply);
            const sender = inq.buyer_name || "Customer";
            const initial = sender.trim().charAt(0).toUpperCase() || "C";
            return (
              <div
                key={inq.id}
                data-testid={`store-inquiry-${inq.id}`}
                className="rounded-2xl border border-[#CFD6D4]/90 bg-[#E8ECEB]/60 p-4 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#22252A] text-xs font-bold text-[#F7F8F7]">
                      {initial}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#22252A]">{sender}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6D7578]">
                        {inq.created_at && <span>{when(inq.created_at)}</span>}
                      </div>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${replied ? "bg-[#E8ECEB] text-[#2E7D4F] ring-1 ring-inset ring-emerald-200" : "bg-[#FDF3DC] text-[#7A4E00] ring-1 ring-inset ring-[#F0CE86]"}`}>
                    {replied ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {replied ? "Replied" : "Awaiting reply"}
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-[#CFD6D4]/80 bg-[#F7F8F7] px-3.5 py-2.5">
                  <p className="text-sm text-[#22252A]">{inq.question}</p>
                </div>

                {replied ? (
                  <div className="mt-2.5 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/70 px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2E7D4F]">Your reply</p>
                    <p className="mt-0.5 text-sm text-[#22252A]">{inq.seller_reply}</p>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => { e.preventDefault(); sendReply(inq); }}
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <input
                      data-testid={`inquiry-reply-input-${inq.id}`}
                      value={drafts[inq.id] || ""}
                      onChange={(e) => setDrafts((d) => ({ ...d, [inq.id]: e.target.value }))}
                      placeholder="Write a clear reply to the customer…"
                      className="h-11 w-full rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-slate-900 sm:flex-1"
                    />
                    <Btn
                      type="submit"
                      data-testid={`inquiry-reply-send-${inq.id}`}
                      disabled={busyId === inq.id || (drafts[inq.id] || "").trim().length < 2}
                      className="h-11 w-full shrink-0 px-5 sm:w-auto"
                    >
                      <Send className="h-4 w-4" />
                      {busyId === inq.id ? "Sending…" : "Send reply"}
                    </Btn>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
      </Panel>
    </div>
  );
}
