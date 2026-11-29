import { cn } from "@/lib/utils";

/**
 * BlipOutWordmark
 * variant="default"  — light backgrounds: "Blip" dark navy, "Out" indigo
 * variant="dark"     — dark backgrounds:  "Blip" white,     "Out" indigo-300
 */
export function BlipOutWordmark({ className, markClassName, textClassName, variant = "default" }) {
  const isDark = variant === "dark";
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className={cn(
        "relative flex size-12 items-center justify-center overflow-hidden rounded-2xl",
        markClassName
      )}>
        <img
          src="/blipout-logo.png"
          alt="BlipOut logo"
          className="size-full object-cover"
        />
      </div>

      <span className={cn("text-[1.6rem] font-extrabold leading-none tracking-[-0.05em] sm:text-[1.8rem]", textClassName)}>
        <span className={isDark ? "text-white" : "text-[#131b2e]"}>Blip</span>
        <span className={isDark ? "text-[#a5b4fc]" : "text-[#4f46e5]"}>Out</span>
      </span>
    </div>
  );
}
