import { useEffect, useState } from "react";
import { Minus, Plus, RefreshCw } from "lucide-react";
import { mediaUrl } from "@/lib/normalize";

export const Monogram = ({ name = "", className = "" }) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "B";
  return (
    <div className={`grid place-items-center bg-gradient-to-br from-[#FDF3DC] to-[#F9E5B5] font-display font-semibold tracking-tight text-[#C98200] select-none ${className}`}>
      <span className="text-lg">{initials}</span>
    </div>
  );
};

export const Img = ({ src, name, className = "", fallback, contain = false }) => {
  const [bad, setBad] = useState(false);
  const resolved = mediaUrl(src);
  useEffect(() => { setBad(false); }, [resolved]);
  if (!resolved || bad) return fallback || <Monogram name={name} className={className} />;
  return <img src={resolved} alt={name} loading="lazy" onError={() => setBad(true)} className={`${contain ? "object-contain" : "object-cover"} ${className}`} />;
};

export const LiveDot = ({ color = "bg-[#E59500]" }) => (
  <span className="relative flex h-2 w-2">
    <span className={`live-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-60`} />
    <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
  </span>
);

const TONES = {
  emerald: "bg-[#E8ECEB] text-[#2E7D4F] ring-[#CFD6D4]",
  teal: "bg-[#E8ECEB] text-[#2E7D4F] ring-[#CFD6D4]",
  blue: "bg-[#FDF3DC] text-[#7A4E00] ring-[#F0CE86]",
  amber: "bg-[#FDF3DC] text-[#7A4E00] ring-[#F0CE86]",
  rose: "bg-[#FBECEF] text-[#B4233C] ring-[#E8B8C0]",
  purple: "bg-[#FDF3DC] text-[#7A4E00] ring-[#F0CE86]",
  terracotta: "bg-[#FDF3DC] text-[#7A4E00] ring-[#F0CE86]",
  slate: "bg-[#DDE3E1] text-[#353B3E] ring-[#CFD6D4]",
};

export const Badge = ({ tone = "slate", children, testid }) => (
  <span data-testid={testid} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${TONES[tone] || TONES.slate}`}>{children}</span>
);

export const STATUS = {
  pending: ["Waiting for store", "amber"],
  placed: ["Placed", "slate"],
  new: ["New", "slate"],
  confirmed: ["Accepted", "teal"],
  delivered: ["Completed", "teal"],
  completed: ["Completed", "teal"],
  disputed: ["Under review", "rose"],
  refunded: ["Refunded", "teal"],
  out_for_delivery: ["Out for delivery", "amber"],
  preparing: ["Preparing", "teal"],
  ready_for_pickup: ["Ready to get it myself", "teal"],
  store_handoff: ["Out for delivery", "amber"],
  cancelled: ["Cancelled", "rose"],
};

export const StatusBadge = ({ status, testid }) => {
  const [label, tone] = STATUS[status] || [String(status || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), "slate"];
  return <Badge tone={tone} testid={testid}>{label}</Badge>;
};

export const Stepper = ({ qty, onChange, testid, disabled, maxQty = Number.MAX_SAFE_INTEGER }) =>
  qty ? (
    <div className="flex h-9 shrink-0 items-center overflow-hidden rounded-lg bg-[#E59500] text-[#22252A] shadow-sm">
      <button type="button" data-testid={`${testid}-dec`} onClick={() => onChange(qty - 1)} className="grid h-9 w-8 place-items-center transition-colors hover:bg-[#C98200]" aria-label={qty === 1 ? "Remove" : "Decrease"}><Minus className="h-3.5 w-3.5" /></button>
      <span data-testid={`${testid}-qty`} aria-live="polite" className="min-w-5 text-center text-xs font-bold tabular-nums">{qty}</span>
      <button type="button" data-testid={`${testid}-inc`} disabled={disabled || qty >= maxQty} onClick={() => onChange(qty + 1)} className="grid h-9 w-8 place-items-center transition-colors hover:bg-[#C98200] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Increase"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  ) : (
    <button type="button" data-testid={`${testid}-add`} disabled={disabled || maxQty < 1} onClick={() => onChange(1)}
      className="h-9 shrink-0 rounded-lg bg-[#E59500] px-3.5 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200] active:scale-[0.98] disabled:opacity-40">
      Add
    </button>
  );

export const ErrorState = ({ message, onRetry, testid = "error-state" }) => (
  <div data-testid={testid} className="flex flex-col items-center rounded-2xl border border-rose-200 bg-[#F7F8F7] px-6 py-10 text-center shadow-card">
    <p className="font-display text-sm font-semibold text-[#22252A]">Something went wrong</p>
    <p className="mt-1 max-w-sm text-sm text-[#4E5659]">{message}</p>
    {onRetry && (
      <button type="button" data-testid={`${testid}-retry`} onClick={onRetry} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#E59500] px-5 text-sm font-semibold text-[#22252A] transition-all hover:bg-[#C98200] active:scale-[0.98]">
        <RefreshCw className="h-3.5 w-3.5" /> Try again
      </button>
    )}
  </div>
);

export const EmptyState = ({ title, text, action, testid }) => (
  <div data-testid={testid} className="flex flex-col items-center rounded-2xl border border-dashed border-[#BCC5C2] bg-[#E8ECEB]/80 px-6 py-12 text-center">
    <p className="font-display text-sm font-semibold text-[#22252A]">{title}</p>
    {text && <p className="mt-1.5 max-w-sm text-sm text-[#4E5659]">{text}</p>}
    {action}
  </div>
);

export const Btn = ({ variant = "primary", className = "", ...p }) => (
  <button type="button" {...p} className={`inline-flex h-11 min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${
    variant === "primary"
      ? "bg-[#E59500] text-[#22252A] shadow-sm hover:bg-[#C98200]"
      : variant === "blue"
        ? "bg-[#E59500] text-[#22252A] shadow-sm hover:bg-[#C98200]"
        : variant === "danger"
          ? "bg-[#FBECEF] text-[#B4233C] hover:bg-[#F5D5DC]"
          : variant === "teal"
            ? "bg-[#22252A] text-[#F7F8F7] shadow-sm hover:bg-[#353B3E]"
            : "border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:border-[#E59500] hover:bg-[#FDF3DC]"
  } ${className}`} />
);
