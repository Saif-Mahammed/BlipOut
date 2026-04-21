/* eslint-disable react-refresh/only-export-components */
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3 transition-[color,box-shadow,background-color,border-color] focus-visible:ring-[3px] focus-visible:ring-[#6c5ce7]/20",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#1e1633] text-[#f5f6fa] [a&]:hover:bg-[#2a2147]",
        secondary:
          "border-transparent bg-[#ede9ff] text-[#6c5ce7] [a&]:hover:bg-[#e3ddff]",
        destructive:
          "border-transparent bg-[#c94d37] text-white [a&]:hover:bg-[#b9412c]",
        outline:
          "border-[#1e1633]/10 bg-white/80 text-[#6f7291] [a&]:hover:bg-white [a&]:hover:text-[#1e1633]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props} />
  );
}

export { Badge, badgeVariants }
