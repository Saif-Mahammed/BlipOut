import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3 transition-[color,box-shadow,background-color] focus-visible:ring-[3px] focus-visible:ring-[#e46c52]/20",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#201915] text-[#f9f2ea] [a&]:hover:bg-[#2e2320]",
        secondary:
          "border-transparent bg-[#f1dbcf] text-[#a0503c] [a&]:hover:bg-[#ecd0c3]",
        destructive:
          "border-transparent bg-[#c94d37] text-white [a&]:hover:bg-[#b9412c]",
        outline:
          "border-[#191412]/10 bg-white/72 text-[#65564d] [a&]:hover:bg-white [a&]:hover:text-[#191412]",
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
