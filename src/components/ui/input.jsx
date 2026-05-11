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
        "file:text-[#131b2e] placeholder:text-[#8b8fa7] selection:bg-[#131b2e] selection:text-[#faf8ff] flex h-11 w-full min-w-0 rounded-2xl border border-[#131b2e]/10 bg-white/82 px-4 py-2 text-base text-[#131b2e] shadow-[0_10px_30px_rgba(30,22,51,0.06)] transition-[border-color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-[#4f46e5] focus-visible:bg-white focus-visible:ring-[4px] focus-visible:ring-[#4f46e5]/12",
        "aria-invalid:border-[#e74c3c] aria-invalid:ring-[4px] aria-invalid:ring-[#e74c3c]/10",
        className
      )}
      {...props} />
  );
}

export { Input }
