import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";

export const useIsMobile = () => {
  const q = "(max-width: 639px)";
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
};

export default function ResponsiveSheet({ open, onOpenChange, title, description, children, testid, className = "", dismissible = true }) {
  const mobile = useIsMobile();
  if (mobile)
    return (
      <Drawer open={open} onOpenChange={onOpenChange} dismissible={dismissible}>
        <DrawerContent data-testid={testid} className="flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[24px] border-[#CFD6D4] bg-[#E8ECEB]">
          <DrawerTitle className="sr-only">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{description || title}</DrawerDescription>
          {dismissible && (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close"
              className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full text-[#4E5659] hover:bg-[#D6DDDB] hover:text-[#22252A]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className={`min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+18px)] pt-3 ${className}`}>{children}</div>
        </DrawerContent>
      </Drawer>
    );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid={testid} onInteractOutside={(e) => !dismissible && e.preventDefault()}
        className={`max-h-[90dvh] overflow-y-auto rounded-[20px] border-[#CFD6D4] bg-[#E8ECEB] p-7 shadow-[0_24px_60px_-12px_rgba(34, 37, 42,.22)] sm:max-w-md ${className}`}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description || title}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
