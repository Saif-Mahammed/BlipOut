import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { Link } from "react-router-dom";
import { Badge } from "@/components/Primitives";

export const Shell = ({ title, subtitle, actions, children, testid }) => {
  const { isAuthed } = useAuth();
  return (
    <div data-testid={testid} className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      {!isAuthed && (
        <div data-testid="preview-notice" className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white shadow-card px-4 py-3 text-sm text-slate-600">
          <span>Preview mode. Sign in with the right account to load live data.</span>
          <Link to="/login" className="font-semibold text-slate-900 underline-offset-4 hover:underline">Sign in</Link>
        </div>
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
};

export const Kpi = ({ label, value, loading, testid, hint, className = "" }) => (
  <div data-testid={testid} className={`${className} min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5`}>
    <p className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-500 sm:text-xs">{label}</p>
    {loading ? <Skeleton className="mt-3 h-8 w-20 rounded-lg bg-slate-200/70" /> : <div className="mt-2 truncate text-xl font-semibold sm:text-2xl tabular-nums tracking-tight text-slate-900">{value ?? "—"}</div>}
    {hint && <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-400">{hint}</p>}
  </div>
);

export const Toggle = ({ label, checked, onChange, disabled, testid }) => (
  <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
    <span className="text-sm font-medium text-slate-900">{label}</span>
    <Switch data-testid={testid} checked={!!checked} onCheckedChange={onChange} disabled={disabled} className="data-[state=checked]:bg-slate-900" />
  </label>
);

export const Panel = ({ title, meta, children, testid }) => (
  <section data-testid={testid} className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-card">
    {title && (
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
        {meta && <span className="text-xs text-slate-500">{meta}</span>}
      </div>
    )}
    {children}
  </section>
);

export const KindBadge = ({ kind }) => <Badge tone="slate">{kind === "pickup" ? "Pickup" : "Delivery"}</Badge>;

export const SubTabs = ({ tabs, value, onChange, prefix }) => (
  <div role="tablist" className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,#000_85%,transparent)] sm:mx-0 sm:px-0 sm:[mask-image:none]">
    {tabs.map(([k, l, n]) => (
      <button key={k} type="button" role="tab" aria-selected={value === k} data-testid={`${prefix}-${k}`} onClick={() => onChange(k)}
        className={`flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${value === k ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900"}`}>
        {l}{n != null && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${value === k ? "bg-white/15" : "bg-slate-100"}`}>{n}</span>}
      </button>
    ))}
  </div>
);

export const ListSkeleton = ({ rows = 3, h = "h-24" }) => (
  <div className="space-y-2 p-4">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className={`${h} rounded-xl bg-slate-200/70`} />)}</div>
);

export const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
