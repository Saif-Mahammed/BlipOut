import { useCallback, useEffect, useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";

export default function AriaRelayInbox() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState({});
  const [sendingId, setSendingId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.storeAriaInquiries();
      setItems(Array.isArray(res) ? res : []);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  const sendReply = async (id) => {
    const reply = String(drafts[id] || "").trim();
    if (!reply || sendingId) return;
    setSendingId(id);
    try {
      await api.replyAriaInquiry(id, { reply });
      setDrafts((prev) => ({ ...prev, [id]: "" }));
      toast.success("Reply moderated, translated, and sent via Aria!");
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSendingId(null);
    }
  };

  if (!loading && items.length === 0) return null;

  return (
    <div className="mb-4 rounded-2xl border border-[#BCC5C2] bg-[#E8ECEB] p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#22252A] text-[#BCC5C2]">
          <Sparkles className="h-4 w-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold text-[#22252A]">Aria Relay · Pre-Order Questions</h3>
          <p className="text-[11px] text-[#6D7578]">Answers are auto-moderated &amp; translated into the customer&apos;s language. Phone numbers stay private.</p>
        </div>
      </div>

      {loading ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-[#6D7578]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading questions…
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#E8ECEB] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#4E5659]">
                  {item.status === "open" ? "Waiting for reply" : "Answered"} · {String(item.customer_lang || "en").toUpperCase()}
                </span>
                <span className="text-[10px] text-[#8F8476]">
                  {new Date(item.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-[#22252A]">
                {item.question_translated || item.question_text}
              </p>
              {item.question_translated && item.question_translated !== item.question_text && (
                <p className="mt-0.5 text-[11px] text-[#6D7578]">Original: {item.question_text}</p>
              )}
              {item.status === "answered" ? (
                <p className="mt-2 rounded-lg bg-[#E8ECEB] px-2.5 py-1.5 text-xs text-emerald-800">
                  <strong>Replied:</strong> {item.reply_text}
                </p>
              ) : (
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={drafts[item.id] || ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder="Type a short reply (no phone/UPI)…"
                    maxLength={500}
                    className="h-9 flex-1 rounded-full border border-[#BCC5C2] bg-[#E8ECEB] px-3 text-xs text-[#22252A] focus:border-[#22252A] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={sendingId === item.id || !String(drafts[item.id] || "").trim()}
                    onClick={() => sendReply(item.id)}
                    className="inline-flex h-9 items-center gap-1 rounded-full bg-[#22252A] px-3.5 text-xs font-semibold text-[#F7F8F7] hover:bg-[#2E333A] disabled:opacity-40"
                  >
                    {sendingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Send
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
