import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}) {
  return (
    <span
      data-slot="skeleton"
      className={cn("rounded-md inline-block", className)}
      {...props} />
  );
}

export { Skeleton }
