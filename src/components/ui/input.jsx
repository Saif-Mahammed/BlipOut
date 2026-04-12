import * as React from "react"

import { cn } from "@/lib/utils"

function Input({
  className,
  type,
  ...props
}) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-[#201b19] placeholder:text-[#8f7d73] selection:bg-[#201b19] selection:text-[#f7efe2] flex h-11 w-full min-w-0 rounded-2xl border border-[#201b19]/10 bg-white/72 px-4 py-2 text-base text-[#201b19] shadow-[0_10px_30px_rgba(35,24,20,0.05)] transition-[border-color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-[#e46c52]/35 focus-visible:bg-white focus-visible:ring-[4px] focus-visible:ring-[#e46c52]/12",
        "aria-invalid:border-[#c94d37] aria-invalid:ring-[4px] aria-invalid:ring-[#c94d37]/10",
        className
      )}
      {...props} />
  );
}

export { Input }
