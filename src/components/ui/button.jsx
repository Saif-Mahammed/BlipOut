/* eslint-disable react-refresh/only-export-components */
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-[#6c5ce7]/25 [text-rendering:geometricPrecision] [-webkit-font-smoothing:antialiased] touch-manipulation",
  {
    variants: {
      variant: {
        default:
          "bg-[#6c5ce7] !text-[#f5f6fa] shadow-[0_18px_40px_rgba(108,92,231,0.28)] hover:-translate-y-0.5 hover:bg-[#5b4ed0]",
        destructive:
          "bg-[#e74c3c] text-white shadow-[0_12px_28px_rgba(231,76,60,0.24)] hover:-translate-y-0.5 hover:bg-[#d8402e]",
        outline:
          "border border-[#1e1633]/10 bg-white/82 text-[#1e1633] shadow-sm hover:-translate-y-0.5 hover:bg-white",
        secondary:
          "bg-[#2a2147] text-[#f5f6fa] shadow-[0_16px_34px_rgba(42,33,71,0.24)] hover:-translate-y-0.5 hover:bg-[#211a38]",
        ghost:
          "text-[#6f7291] hover:bg-white/70 hover:text-[#1e1633]",
        link: "text-[#1e1633] underline-offset-4 hover:text-[#6c5ce7] hover:underline",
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
