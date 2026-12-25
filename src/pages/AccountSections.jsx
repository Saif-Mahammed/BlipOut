import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronUp, Plus, LifeBuoy, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { inr, num } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Btn, EmptyState, ErrorState, Badge } from "@/components/Primitives";
import { when } from "@/components/Dash";
import BackButton from "@/components/BackButton";

const label = (t = "") => String(t).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const Page = ({ title, sub, children, testid }) => (
  <div data-testid={testid} className="mx-auto max-w-3xl px-4 pb-28 pt-4 sm:px-6 lg:pb-16">
    <BackButton fallback="/account" label="Account" />
    <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#22252A] sm:text-3xl">{title}</h1>
    {sub && <p className="mt-1 text-sm text-[#6D7578]">{sub}</p>}
    <div className="mt-6 space-y-4">{children}</div>
  </div>
);

export function WalletPage() {
  const { isAuthed } = useAuth();
  const { wallet, setTopupOpen } = useShop();
  const res = useLoad(() => api.wallet().then((d) => asList(d?.transactions ?? d, "transactions")), [], isAuthed);
  if (!isAuthed) return <Navigate to="/login" replace />;
  return (
    <Page testid="wallet-page" title="Wallet" sub="Balance and every credit or debit on your account.">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-[#E59500] to-[#7A4E00] p-5 text-[#F7F8F7] shadow-card">
        <div><p className="text-xs font-medium uppercase tracking-wider text-indigo-200">Available balance</p><p data-testid="wallet-page-balance" className="mt-1 font-display text-3xl font-semibold tabular-nums">{wallet === null ? "—" : inr(wallet)}</p></div>
        <button type="button" data-testid="wallet-page-topup" onClick={() => setTopupOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#F7F8F7] px-4 text-sm font-semibold text-[#7A4E00] shadow-sm hover:bg-[#FDF3DC]"><Plus className="h-4 w-4" />Add money</button>
      </div>
      <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-[#22252A]">Transactions</p>
        {res.loading ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl bg-slate-200/70" />)}</div>
          : res.error ? <div className="p-4"><ErrorState testid="wallet-tx-error" message={res.error} onRetry={res.reload} /></div>
          : !res.data?.length ? <div className="p-4"><EmptyState testid="wallet-tx-empty" title="No transactions yet" text="Top-ups, payments and refunds will appear here." /></div>
          : <ul className="divide-y divide-slate-100">{res.data.map((t) => {
            const credit = t.direction === "credit";
            const orderLink = t.reference_type === "order" && t.reference_id ? `/orders/${t.reference_id}` : null;
            const row = (
              <>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${credit ? "bg-[#E8ECEB] text-[#2E7D4F]" : "bg-[#DDE3E1] text-[#353B3E]"}`}>{credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-[#22252A]">{t.note || label(t.transaction_type)}</span><span className="text-xs text-[#6D7578]">{when(t.created_at)} · {label(t.status)}</span></span>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${credit ? "text-[#2E7D4F]" : "text-[#22252A]"}`}>{credit ? "+" : "−"}{inr(num(t.amount) ?? 0)}</span>
              </>
            );
            return <li key={t.id}>{orderLink ? <Link to={orderLink} className="flex items-center gap-3 px-4 py-3 hover:bg-[#E8ECEB]">{row}</Link> : <div className="flex items-center gap-3 px-4 py-3">{row}</div>}</li>;
          })}</ul>}
      </div>
    </Page>
  );
}

const TONE = { open: "amber", in_progress: "amber", ai_triaged: "amber", opened: "amber", under_review: "amber", pending: "amber", resolved: "emerald", resolved_refunded: "emerald", resolved_released: "emerald", resolved_for_user: "emerald", resolved_for_store: "emerald", closed: "slate", rejected: "rose" };

function CaseThread({ item }) {
  const [msgs, setMsgs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      if (item.kind === "ticket") {
        const res = await api.supportTicketMessages(item.rawId);
        setMsgs(asList(res, "messages"));
      } else {
        const res = await api.disputeDetails(item.rawId);
        setMsgs(asList(res?.messages ?? res, "messages"));
      }
    } catch (err) {
      setLoadError(errorMessage(err));
      setMsgs([]);
    }
    setLoading(false);
  }, [item.kind, item.rawId]);

  useEffect(() => { load(); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      if (item.kind === "ticket") await api.replySupportTicket(item.rawId, text);
      else await api.replyDispute(item.rawId, text);
      setReply("");
      toast.success("Reply sent to BlipOut support");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setSending(false);
  };

  return (
    <div className="border-t border-slate-100 bg-[#E8ECEB]/70 px-4 py-3 space-y-3">
      {item.note && (
        <div className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/70 px-3 py-2 text-xs text-emerald-900 break-words">
          <span className="font-semibold">Resolution: </span>{item.note}
        </div>
      )}
      {loading ? (
        <Skeleton className="h-10 rounded-xl bg-slate-200/70" />
      ) : loadError ? (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <span>Could not load messages: {loadError}</span>
          <button type="button" onClick={load} className="shrink-0 font-semibold underline">Retry</button>
        </div>
      ) : !msgs?.length ? (
        <p className="text-xs text-[#6D7578]">No replies yet — our team is reviewing this.</p>
      ) : (
        <div className="space-y-2">
          {msgs.map((m) => {
            const isAgent = m.author_type === "agent" || m.sender_user_id !== item.ownerId;
            return (
              <div key={m.id} className={`rounded-xl px-3 py-2 text-xs break-words ${isAgent && item.kind === "ticket" && m.author_type === "agent" ? "border border-[#F0CE86] bg-[#FDF3DC]/70 text-[#22252A]" : "bg-[#F7F8F7] border border-[#CFD6D4]/80 text-[#22252A]"}`}>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#6D7578]">
                  <span className="font-semibold text-[#353B3E]">{m.author_name || (m.author_type === "agent" ? "BlipOut Support" : "Update")}</span>
                  <span className="shrink-0">{when(m.created_at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.message}</p>
              </div>
            );
          })}
        </div>
      )}
      <form onSubmit={send} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Write a follow-up message…"
          maxLength={2000}
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm outline-none focus:border-slate-400"
        />
        <Btn type="submit" disabled={sending || !reply.trim()} className="h-11 shrink-0 px-4">
          <Send className="h-4 w-4" />{sending ? "Sending…" : "Reply"}
        </Btn>
      </form>
      {item.link && (
        <Link to={item.link} className="inline-block text-xs font-medium text-[#353B3E] underline underline-offset-2 hover:text-[#22252A]">
          View order details →
        </Link>
      )}
    </div>
  );
}

export function SupportPage() {
  const { isAuthed, user } = useAuth();
  const tickets = useLoad(() => api.supportTickets().then((d) => asList(d, "tickets")), [], isAuthed);
  const disputes = useLoad(() => api.myDisputes().then((d) => asList(d, "disputes")), [], isAuthed);
  const [f, setF] = useState({ subject: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  if (!isAuthed) return <Navigate to="/login" replace />;
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await api.createSupportTicket({ ...f, category: "general" }); toast.success("Ticket created — we'll reply here"); setF({ subject: "", description: "" }); tickets.reload(); }
    catch (err) { toast.error(errorMessage(err)); }
    setBusy(false);
  };
  const items = [
    ...(tickets.data || []).map((t) => ({ id: `t-${t.id}`, rawId: t.id, kind: "ticket", ownerId: user?.id, title: t.subject, meta: `Ticket ${t.ticket_number || ""} · ${when(t.created_at || t.last_activity_at)}`, status: t.status, note: t.resolution_note, link: t.order_id ? `/orders/${t.order_id}` : null })),
    ...(disputes.data || []).map((d) => ({ id: `d-${d.id}`, rawId: d.id, kind: "dispute", ownerId: user?.id, title: label(d.reason || d.dispute_type || "Order issue"), meta: `Order issue · ${when(d.created_at)}`, status: d.status, note: d.resolution_summary, link: d.order_id ? `/orders/${d.order_id}` : null })),
  ];
  return (
    <Page testid="support-page" title="Help & support" sub="For order problems, open the order and tap “Report an issue” — refunds are handled there.">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#22252A]"><LifeBuoy className="h-4 w-4" />Contact BlipOut</p>
        <label className="block"><span className="mb-1 block text-xs font-medium text-[#4E5659]">Subject</span><input data-testid="support-subject" required minLength={3} maxLength={160} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className="h-11 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm outline-none focus:border-slate-400 focus:bg-[#F7F8F7]" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium text-[#4E5659]">How can we help?</span><textarea data-testid="support-description" required minLength={10} maxLength={2000} rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3 text-sm outline-none focus:border-slate-400 focus:bg-[#F7F8F7]" /></label>
        <Btn type="submit" data-testid="support-submit" disabled={busy || f.subject.trim().length < 3 || f.description.trim().length < 10} className="w-full"><Send className="h-4 w-4" />{busy ? "Sending…" : "Send"}</Btn>
      </form>
      <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card overflow-hidden">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-[#22252A]">Your requests</p>
        {tickets.loading || disputes.loading ? <div className="p-4"><Skeleton className="h-14 rounded-xl bg-slate-200/70" /></div>
          : tickets.error ? <div className="p-4"><ErrorState testid="support-error" message={tickets.error} onRetry={tickets.reload} /></div>
          : !items.length ? <div className="p-4"><EmptyState testid="support-empty" title="No requests yet" text="Tickets and order issues you raise will show here with their status." /></div>
          : <ul className="divide-y divide-slate-100">{items.map((t) => {
            const expanded = openId === t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(expanded ? null : t.id)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-[#E8ECEB]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-[#22252A]">{t.title}</span>
                    <span className="block truncate text-xs text-[#6D7578]">{t.meta}</span>
                  </span>
                  <Badge tone={TONE[String(t.status).toLowerCase()] || "slate"}>{label(t.status || "open")}</Badge>
                  {expanded ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>
                {expanded && <CaseThread item={t} />}
              </li>
            );
          })}</ul>}
      </div>
    </Page>
  );
}
