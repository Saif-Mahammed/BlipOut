import { useEffect, useState } from "react";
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
        <DrawerContent data-testid={testid} className="max-h-[92dvh] rounded-t-[24px] border-slate-200 bg-white">
          <DrawerTitle className="sr-only">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{description || title}</DrawerDescription>
          <div className={`overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2 ${className}`}>{children}</div>
        </DrawerContent>
      </Drawer>
    );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid={testid} onInteractOutside={(e) => !dismissible && e.preventDefault()}
        className={`rounded-[20px] border-slate-200 bg-white p-7 shadow-[0_24px_60px_-12px_rgba(15,23,42,.25)] sm:max-w-md ${className}`}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description || title}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
