import { cn } from "@/lib/utils";

export function BlipOutWordmark({ className }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative flex size-12 items-center justify-center overflow-hidden rounded-2xl border border-white/12 bg-[linear-gradient(180deg,#2a2147_0%,#1e1633_100%)] shadow-[0_18px_40px_rgba(18,12,36,0.38)]">
        <img
          src="/blipout-logo-mark.jpg"
          alt="BlipOut logo"
          className="size-full object-cover"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[1.6rem] font-extrabold leading-none tracking-[-0.05em] sm:text-[1.8rem]">
          <span className="text-[#1e1633]">Blip</span>
          <span className="text-[#6c5ce7]">Out</span>
        </span>
      </div>
    </div>
  );
}
