import { useState } from "react";
import { toast } from "sonner";
import { MessageCircleQuestion, MessageSquare, Send, CheckCircle2, Clock, Phone } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Panel, when } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

export default function StoreMessages({ storeId, inquiries, chatThreads = [], onOpenChat }) {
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
        title={<span className="flex items-center gap-2"><Phone className="h-4 w-4 text-[#7C5E3C]" />Direct Calls &amp; Live Chat</span>}
        meta="Answer customer calls or reply directly"
      >
        {!chatThreads.length ? (
          <div className="p-4">
            <EmptyState
              title="No live calls or chats yet"
              text="When a customer taps Chat / Call Store on your store page, their thread appears here."
            />
          </div>
        ) : (
          <div className="divide-y divide-[#EDE6DA]">
            {chatThreads.map((thread) => (
              <div key={thread.customer_user_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1C1915]">{thread.customer_name || "Customer"}</p>
                  <p className="truncate text-xs text-[#6B6156]">
                    {thread.message_text || (thread.message_type?.startsWith("call_") ? "Voice call activity" : "New message")}
                    {thread.created_at ? ` · ${when(thread.created_at)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChat?.(thread)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#1C1915] px-4 text-xs font-semibold text-[#FAF7F2] hover:bg-[#332D26]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <Phone className="h-3.5 w-3.5" />
                  Open
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
      title={<span className="flex items-center gap-2"><MessageCircleQuestion className="h-4 w-4 text-[#7C5E3C]" />Customer Messages</span>}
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
                className="rounded-2xl border border-slate-200/90 bg-[#FAF7F2]/60 p-4 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {initial}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{sender}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {inq.buyer_phone && (
                          <a href={`tel:${inq.buyer_phone}`} className="inline-flex items-center gap-1 hover:text-slate-900 hover:underline">
                            <Phone className="h-3 w-3" />
                            {inq.buyer_phone}
                          </a>
                        )}
                        {inq.created_at && <span>· {when(inq.created_at)}</span>}
                      </div>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${replied ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200" : "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200"}`}>
                    {replied ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {replied ? "Replied" : "Awaiting reply"}
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                  <p className="text-sm text-slate-900">{inq.question}</p>
                </div>

                {replied ? (
                  <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Your reply</p>
                    <p className="mt-0.5 text-sm text-slate-900">{inq.seller_reply}</p>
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
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900 sm:flex-1"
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
