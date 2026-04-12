import { cn } from "@/lib/utils";

export function AmbientBackdrop({ className, children }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_10%,rgba(165,99,63,0.12),transparent_22%),radial-gradient(circle_at_88%_16%,rgba(89,112,100,0.09),transparent_20%),radial-gradient(circle_at_80%_84%,rgba(194,138,106,0.08),transparent_18%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[linear-gradient(180deg,rgba(255,255,255,0.62),transparent)]" />
      <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(rgba(255,255,255,0.22)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:88px_88px]" />
      <div className="pulse-glow pointer-events-none absolute -left-10 top-24 h-56 w-56 rounded-full bg-[#d8bca1]/18" />
      <div className="float-slow pointer-events-none absolute right-[7%] top-28 hidden h-64 w-64 rounded-full bg-white/22 blur-3xl lg:block" />
      <div className="float-slower pointer-events-none absolute bottom-10 left-[10%] hidden h-44 w-44 rounded-full bg-[#efe0d2]/38 blur-3xl lg:block" />
      {children}
    </div>
  );
}
