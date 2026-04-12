import { cn } from "@/lib/utils";

export function BlipOutWordmark({ className }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative flex size-11 items-center justify-center overflow-hidden rounded-2xl border border-white/60 bg-[linear-gradient(135deg,#1f2b27_0%,#476056_52%,#efe6da_100%)] shadow-[0_18px_40px_rgba(31,43,39,0.18)]">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.85),transparent_52%)]" />
        <span className="relative text-lg font-bold tracking-[-0.06em] text-[#1d1714]">
          B
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[1.6rem] font-extrabold leading-none tracking-[-0.05em] text-[#171b1a] sm:text-[1.8rem]">
          BlipOut
        </span>
      </div>
    </div>
  );
}
