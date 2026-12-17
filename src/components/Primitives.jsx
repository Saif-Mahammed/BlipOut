import { useState } from "react";
import { Minus, Plus, RefreshCw } from "lucide-react";

export const Monogram = ({ name = "", className = "" }) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "B";
  return (
    <div className={`grid place-items-center bg-slate-100 font-semibold tracking-tight text-slate-400 ${className}`}>
      <span className="text-xl">{initials}</span>
    </div>
  );
};

export const Img = ({ src, name, className = "", fallback }) => {
  const [bad, setBad] = useState(false);
  if (!src || bad) return fallback || <Monogram name={name} className={className} />;
  return <img src={src} alt={name} loading="lazy" onError={() => setBad(true)} className={`object-cover ${className}`} />;
};

export const LiveDot = ({ color = "bg-emerald-500" }) => (
  <span className="relative flex h-2 w-2">
    <span className={`live-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-60`} />
    <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
  </span>
);

const TONES = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
};
export const Badge = ({ tone = "slate", children, testid }) => (
  <span data-testid={testid} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${TONES[tone]}`}>{children}</span>
);

export const STATUS = {
  pending: ["Waiting for store", "amber"],
  placed: ["Placed", "slate"],
  new: ["New", "slate"],
  confirmed: ["Accepted", "slate"],
  delivered: ["Completed", "emerald"],
  completed: ["Completed", "emerald"],
  disputed: ["Under review", "rose"],
  refunded: ["Refunded", "emerald"],
  out_for_delivery: ["Out for delivery", "amber"],
  preparing: ["Preparing", "amber"],
  ready_for_pickup: ["Ready for pickup", "amber"],
  store_handoff: ["With store delivery", "amber"],
  cancelled: ["Cancelled", "rose"],
};
export const StatusBadge = ({ status, testid }) => {
  const [label, tone] = STATUS[status] || [String(status || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), "slate"];
  return <Badge tone={tone} testid={testid}>{label}</Badge>;
};

export const Stepper = ({ qty, onChange, testid, disabled, maxQty = Number.MAX_SAFE_INTEGER }) =>
  qty ? (
    <div className="flex h-10 shrink-0 items-center rounded-full bg-[#1C1915] text-[#FAF7F2]">
      <button type="button" data-testid={`${testid}-dec`} onClick={() => onChange(qty - 1)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#332D26] transition-colors" aria-label={qty === 1 ? "Remove" : "Decrease"}><Minus className="h-3.5 w-3.5" /></button>
      <span data-testid={`${testid}-qty`} aria-live="polite" className="min-w-5 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <button type="button" data-testid={`${testid}-inc`} disabled={disabled || qty >= maxQty} onClick={() => onChange(qty + 1)} className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-[#332D26] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Increase"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  ) : (
    <button type="button" data-testid={`${testid}-add`} disabled={disabled || maxQty < 1} onClick={() => onChange(1)}
      className="h-10 shrink-0 rounded-full border border-[#D8CBB8] bg-white px-4 text-sm font-semibold text-[#1C1915] hover:border-[#1C1915] hover:bg-[#F3EEE6] disabled:opacity-40 transition-colors">
      Add
    </button>
  );

export const ErrorState = ({ message, onRetry, testid = "error-state" }) => (
  <div data-testid={testid} className="flex flex-col items-center rounded-2xl border border-[#E5DDD0] bg-white shadow-card px-6 py-12 text-center">
    <p className="text-sm font-medium text-[#1C1915]">Something went wrong</p>
    <p className="mt-1 max-w-sm text-sm text-[#5C5347]">{message}</p>
    {onRetry && (
      <button type="button" data-testid={`${testid}-retry`} onClick={onRetry} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#1C1915] px-5 text-sm font-medium text-[#FAF7F2] hover:bg-[#332D26] transition-colors">
        <RefreshCw className="h-3.5 w-3.5" /> Try again
      </button>
    )}
  </div>
);

export const EmptyState = ({ title, text, action, testid }) => (
  <div data-testid={testid} className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
    <p className="text-sm font-medium text-slate-900">{title}</p>
    {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
    {action}
  </div>
);

export const Btn = ({ variant = "primary", className = "", ...p }) => (
  <button type="button" {...p} className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-[background-color,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${
    variant === "primary" ? "bg-slate-900 text-white hover:bg-slate-800" : "border border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200"
  } ${className}`} />
);
