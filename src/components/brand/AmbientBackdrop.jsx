import { cn } from "@/lib/utils";

export function AmbientBackdrop({ className, children }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_10%,rgba(108,92,231,0.2),transparent_22%),radial-gradient(circle_at_88%_16%,rgba(155,89,182,0.18),transparent_20%),radial-gradient(circle_at_80%_84%,rgba(52,152,219,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[linear-gradient(180deg,rgba(255,255,255,0.18),transparent)]" />
      <div className="pointer-events-none absolute inset-0 opacity-15 [background-image:linear-gradient(rgba(255,255,255,0.16)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:88px_88px]" />
      <div className="pulse-glow pointer-events-none absolute -left-10 top-24 h-56 w-56 rounded-full bg-[#6c5ce7]/25" />
      <div className="float-slow pointer-events-none absolute right-[7%] top-28 hidden h-64 w-64 rounded-full bg-[#9b59b6]/20 blur-3xl lg:block" />
      <div className="float-slower pointer-events-none absolute bottom-10 left-[10%] hidden h-44 w-44 rounded-full bg-[#3498db]/24 blur-3xl lg:block" />
      {children}
    </div>
  );
}
