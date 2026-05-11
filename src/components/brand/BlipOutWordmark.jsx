import { cn } from "@/lib/utils";

export function BlipOutWordmark({ className, markClassName, textClassName }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className={cn("relative flex size-12 items-center justify-center overflow-hidden rounded-2xl border border-white/12 bg-[linear-gradient(180deg,#283044_0%,#131b2e_100%)] shadow-[0_18px_40px_rgba(18,12,36,0.38)]", markClassName)}>
        <img
          src="/blipout-logo-mark.jpg"
          alt="BlipOut logo"
          className="size-full object-cover"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className={cn("text-[1.6rem] font-extrabold leading-none tracking-[-0.05em] sm:text-[1.8rem]", textClassName)}>
          <span className="text-[#131b2e]">Blip</span>
          <span className="text-[#4f46e5]">Out</span>
        </span>
      </div>
    </div>
  );
}
