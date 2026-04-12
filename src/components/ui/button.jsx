import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-300 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-[#e46c52]/20 [text-rendering:geometricPrecision] [-webkit-font-smoothing:antialiased] [text-shadow:0_1px_0_rgba(0,0,0,0.08)]",
  {
    variants: {
      variant: {
        default:
          "bg-[#1f2b27] !text-[#fffaf5] shadow-[0_18px_40px_rgba(31,43,39,0.22)] hover:-translate-y-0.5 hover:bg-[#2a3834]",
        destructive:
          "bg-[#c94d37] text-white shadow-[0_12px_28px_rgba(201,77,55,0.22)] hover:-translate-y-0.5 hover:bg-[#b9412c]",
        outline:
          "border border-[#191412]/10 bg-white/78 text-[#191412] shadow-sm hover:-translate-y-0.5 hover:bg-white",
        secondary:
          "bg-[#a5633f] text-[#fff7f1] shadow-[0_16px_34px_rgba(165,99,63,0.2)] hover:-translate-y-0.5 hover:bg-[#925635]",
        ghost:
          "text-[#65564d] hover:bg-white/70 hover:text-[#191412]",
        link: "text-[#191412] underline-offset-4 hover:text-[#b55d45] hover:underline",
      },
      size: {
        default: "h-11 px-5 py-2.5 has-[>svg]:px-4",
        sm: "h-9 gap-1.5 px-4 text-xs has-[>svg]:px-3.5",
        lg: "h-12 px-6 text-sm has-[>svg]:px-5",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props} />
  );
}

export { Button, buttonVariants }
