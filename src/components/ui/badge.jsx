/* eslint-disable react-refresh/only-export-components */
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3 transition-[color,box-shadow,background-color,border-color] focus-visible:ring-[3px] focus-visible:ring-[#4f46e5]/20",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#131b2e] text-[#faf8ff] [a&]:hover:bg-[#283044]",
        secondary:
          "border-transparent bg-[#e2dfff] text-[#4f46e5] [a&]:hover:bg-[#c3c0ff]",
        destructive:
          "border-transparent bg-[#c94d37] text-white [a&]:hover:bg-[#b9412c]",
        outline:
          "border-[#131b2e]/10 bg-white/80 text-[#464555] [a&]:hover:bg-white [a&]:hover:text-[#131b2e]",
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
