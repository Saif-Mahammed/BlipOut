import { motion } from "framer-motion";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { Link } from "react-router-dom";
import { Badge } from "@/components/Primitives";
import { SPRING_SNAPPY } from "@/lib/motion";

export const Shell = ({ title, subtitle, actions, children, testid, glow = false }) => {
  const { isAuthed } = useAuth();
  return (
    <div data-testid={testid} className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-16">
      {!isAuthed && (
        <div data-testid="preview-notice" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] px-4 py-3 text-sm text-[#4E5659] shadow-card">
          <span>Preview mode. Sign in with the right account to load live data.</span>
          <Link to="/login" className="font-semibold text-[#E59500] underline-offset-4 hover:underline">Sign in</Link>
        </div>
      )}
      {glow ? (
        <div className="flex flex-col gap-4 border-b border-[#CFD6D4] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#22252A] sm:text-3xl">{title}</h1>
            {subtitle && <div className="mt-1.5 text-sm text-[#4E5659]">{subtitle}</div>}
          </div>
          {actions}
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#22252A] sm:text-3xl">{title}</h1>
            {subtitle && <div className="mt-1.5 text-sm text-[#6D7578]">{subtitle}</div>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </div>
  );
};

export const ShortcutBar = ({ items = [], className = "" }) => (
  <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 ${className}`}>
    {items.map((item) => {
      const Icon = item.icon;
      const cls = `group flex min-h-[56px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.97] ${
        item.active
          ? "border-[#E59500] bg-[#E59500] text-[#22252A] shadow-sm"
          : item.tone === "emerald"
            ? "border-teal-200 bg-teal-50/75 text-teal-900 hover:bg-teal-100/70"
            : item.tone === "amber"
              ? "border-[#F0CE86] bg-[#FDF3DC]/80 text-amber-950 hover:bg-[#F9E5B5]/70"
              : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] shadow-sm hover:border-[#F0CE86] hover:bg-[#FDF3DC]/60"
      }`;
      const body = (
        <>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors ${
            item.active
              ? "bg-[#F7F8F7]/20 text-[#F7F8F7]"
              : item.tone === "emerald"
                ? "bg-teal-100 text-[#E59500]"
                : item.tone === "amber"
                  ? "bg-[#F9E5B5] text-[#7A4E00]"
                  : "bg-[#DDE3E1] text-[#E59500] group-hover:bg-[#F9E5B5]"
          }`}>
            {Icon && <Icon className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold leading-tight sm:text-[13px]">{item.label}</span>
            {item.meta != null && (
              <span className={`mt-0.5 block truncate text-[11px] leading-tight ${item.active ? "text-[#FDF3DC]" : "text-[#4E5659]"}`}>{item.meta}</span>
            )}
          </span>
        </>
      );
      return item.to ? (
        <Link key={item.key || item.label} to={item.to} data-aria-target={item.ariaTarget} data-testid={item.testid} className={cls}>
          {body}
        </Link>
      ) : (
        <button key={item.key || item.label} type="button" onClick={item.onClick} disabled={item.disabled} data-aria-target={item.ariaTarget} data-testid={item.testid} className={`${cls} disabled:opacity-50`}>
          {body}
        </button>
      );
    })}
  </div>
);

export const Kpi = ({ label, value, loading, testid, hint, className = "" }) => (
  <div data-testid={testid} className={`${className} min-w-0 border-l-2 border-[#CFD6D4] px-3 py-1 sm:px-4`}>
    <p className="text-sm font-medium leading-5 text-[#6D7578] sm:text-xs">{label}</p>
    {loading ? <Skeleton className="mt-3 h-8 w-20 rounded-lg bg-slate-200/70" /> : <div className="mt-2 truncate font-display text-xl font-semibold tabular-nums text-[#22252A] sm:text-2xl">{value ?? "—"}</div>}
    {hint && <p className="mt-1 line-clamp-2 text-xs leading-snug text-[#4E5659]">{hint}</p>}
  </div>
);

export const Toggle = ({ label, checked, onChange, disabled, testid }) => (
  <label className="flex items-center gap-3 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-4 py-2.5">
    <span className="text-sm font-medium text-[#22252A]">{label}</span>
    <Switch data-testid={testid} checked={!!checked} onCheckedChange={onChange} disabled={disabled} className="data-[state=checked]:bg-[#E59500]" />
  </label>
);

export const Panel = ({ title, meta, right, children, testid }) => (
  <section data-testid={testid} className="min-w-0 overflow-hidden rounded-xl bg-[#F7F8F7]">
    {(title || meta || right) && (
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#CFD6D4] px-4 py-3.5 sm:px-5 sm:py-4">
        {title && <h2 className="font-display text-base font-semibold text-[#22252A]">{title}</h2>}
        {(meta || right) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {meta && <span className="text-xs font-medium text-[#6D7578]">{meta}</span>}
            {right}
          </div>
        )}
      </div>
    )}
    {children}
  </section>
);

export const KindBadge = ({ kind }) => <Badge tone="slate">{kind === "pickup" ? "Get it myself" : "Delivery"}</Badge>;

export const SubTabs = ({ tabs, value, onChange, prefix }) => (
  <div role="tablist" className="no-scrollbar -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:px-0">
    {tabs.map(([k, l, n]) => {
      const active = value === k;
      return (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={active}
          data-testid={`${prefix}-${k}`}
          data-aria-target={`${prefix}-${k}`}
          onClick={() => onChange(k)}
          className={`relative flex h-10 shrink-0 snap-start items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition-colors ${active ? "text-[#F7F8F7]" : "text-[#4E5659] hover:bg-[#DDE3E1] hover:text-[#22252A]"}`}
        >
          {active && (
            <motion.span
              layoutId={`subtab-${prefix}`}
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-xl bg-[#22252A] shadow-sm"
            />
          )}
          <span className="relative z-10">{l}</span>
          {n != null && (
            <span className={`relative z-10 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${active ? "bg-[#E59500] text-[#22252A]" : n > 0 ? "bg-[#F9E5B5] text-[#573700]" : "bg-[#DDE3E1] text-[#4E5659]"}`}>
              {n}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export const ListSkeleton = ({ rows = 3, h = "h-24" }) => (
  <div className="space-y-2.5 p-4">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className={`${h} rounded-xl bg-[#DDE3E1]`} />)}</div>
);

export const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
