import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Plus, LifeBuoy, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { inr, num } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Btn, EmptyState, ErrorState, Badge } from "@/components/Primitives";
import BackButton from "@/components/BackButton";

const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
const label = (t = "") => String(t).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const Page = ({ title, sub, children, testid }) => (
  <div data-testid={testid} className="mx-auto max-w-3xl px-4 pb-28 pt-4 sm:px-6 lg:pb-16">
    <BackButton fallback="/account" label="Account" />
    <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
    {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-900 p-5 text-white shadow-card">
        <div><p className="text-xs font-medium uppercase tracking-wider text-slate-300">Available balance</p><p data-testid="wallet-page-balance" className="mt-1 text-3xl font-semibold tabular-nums">{wallet === null ? "—" : inr(wallet)}</p></div>
        <button type="button" data-testid="wallet-page-topup" onClick={() => setTopupOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-100"><Plus className="h-4 w-4" />Add money</button>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-card">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">Transactions</p>
        {res.loading ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl bg-slate-200/70" />)}</div>
          : res.error ? <div className="p-4"><ErrorState testid="wallet-tx-error" message={res.error} onRetry={res.reload} /></div>
          : !res.data?.length ? <div className="p-4"><EmptyState testid="wallet-tx-empty" title="No transactions yet" text="Top-ups, payments and refunds will appear here." /></div>
          : <ul className="divide-y divide-slate-100">{res.data.map((t) => {
            const credit = t.direction === "credit";
            const orderLink = t.reference_type === "order" && t.reference_id ? `/orders/${t.reference_id}` : null;
            const row = (
              <>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${credit ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"}`}>{credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{t.note || label(t.transaction_type)}</span><span className="text-xs text-slate-500">{when(t.created_at)} · {label(t.status)}</span></span>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${credit ? "text-emerald-700" : "text-slate-900"}`}>{credit ? "+" : "−"}{inr(num(t.amount) ?? 0)}</span>
              </>
            );
            return <li key={t.id}>{orderLink ? <Link to={orderLink} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">{row}</Link> : <div className="flex items-center gap-3 px-4 py-3">{row}</div>}</li>;
          })}</ul>}
      </div>
    </Page>
  );
}

const TONE = { open: "amber", in_progress: "amber", pending: "amber", resolved: "emerald", closed: "slate", rejected: "rose" };

export function SupportPage() {
  const { isAuthed } = useAuth();
  const tickets = useLoad(() => api.supportTickets().then((d) => asList(d, "tickets")), [], isAuthed);
  const disputes = useLoad(() => api.myDisputes().then((d) => asList(d, "disputes")), [], isAuthed);
  const [f, setF] = useState({ subject: "", description: "" });
  const [busy, setBusy] = useState(false);
  if (!isAuthed) return <Navigate to="/login" replace />;
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await api.createSupportTicket({ ...f, category: "general" }); toast.success("Ticket created — we'll reply here"); setF({ subject: "", description: "" }); tickets.reload(); }
    catch (err) { toast.error(errorMessage(err)); }
    setBusy(false);
  };
  const items = [...(tickets.data || []).map((t) => ({ id: `t-${t.id}`, title: t.subject, meta: `Ticket ${t.ticket_number || ""} · ${when(t.created_at || t.last_activity_at)}`, status: t.status, link: t.order_id ? `/orders/${t.order_id}` : null })),
    ...(disputes.data || []).map((d) => ({ id: `d-${d.id}`, title: label(d.reason || "Order issue"), meta: `Order issue · ${when(d.created_at)}`, status: d.status, link: d.order_id ? `/orders/${d.order_id}` : null }))];
  return (
    <Page testid="support-page" title="Help & support" sub="For order problems, open the order and tap “Report an issue” — refunds are handled there.">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><LifeBuoy className="h-4 w-4" />Contact BlipOut</p>
        <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Subject</span><input data-testid="support-subject" required minLength={3} maxLength={160} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-slate-400 focus:bg-white" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">How can we help?</span><textarea data-testid="support-description" required minLength={10} maxLength={2000} rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-slate-400 focus:bg-white" /></label>
        <Btn type="submit" data-testid="support-submit" disabled={busy || f.subject.trim().length < 3 || f.description.trim().length < 10} className="w-full"><Send className="h-4 w-4" />{busy ? "Sending…" : "Send"}</Btn>
      </form>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-card">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">Your requests</p>
        {tickets.loading || disputes.loading ? <div className="p-4"><Skeleton className="h-14 rounded-xl bg-slate-200/70" /></div>
          : tickets.error ? <div className="p-4"><ErrorState testid="support-error" message={tickets.error} onRetry={tickets.reload} /></div>
          : !items.length ? <div className="p-4"><EmptyState testid="support-empty" title="No requests yet" text="Tickets and order issues you raise will show here with their status." /></div>
          : <ul className="divide-y divide-slate-100">{items.map((t) => {
            const inner = <><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{t.title}</span><span className="text-xs text-slate-500">{t.meta}</span></span><Badge tone={TONE[String(t.status).toLowerCase()] || "slate"}>{label(t.status || "open")}</Badge></>;
            return <li key={t.id}>{t.link ? <Link to={t.link} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">{inner}</Link> : <div className="flex items-center gap-3 px-4 py-3">{inner}</div>}</li>;
          })}</ul>}
      </div>
    </Page>
  );
}
