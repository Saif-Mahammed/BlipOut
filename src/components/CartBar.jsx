import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingCart } from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { inr } from "@/lib/normalize";

const HIDDEN = ["/", "/login", "/store", "/admin"];

export default function CartBar() {
  const { count, total, cartOpen, setCartOpen } = useShop();
  const { pathname } = useLocation();
  const show = count > 0 && !cartOpen && !HIDDEN.includes(pathname);
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+68px)] z-40 px-3 lg:bottom-6">
          <button type="button" data-testid="cart-bar" onClick={() => setCartOpen(true)}
            className="mx-auto flex h-14 w-full max-w-md items-center gap-3 rounded-2xl border border-[#E59500]/20 bg-[#22252A] px-4 text-[#E8ECEB] shadow-[0_16px_40px_-12px_rgba(34, 37, 42,.50)] active:scale-[0.99] transition-transform">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E59500] text-[#22252A]"><ShoppingCart className="h-4 w-4" /></span>
            <span data-testid="cart-bar-summary" className="text-sm font-semibold tabular-nums">{count} {count === 1 ? "item" : "items"} · {inr(total)}</span>
            <span className="ml-auto flex items-center gap-1 text-sm font-semibold text-[#F0CE86]">View Cart<ArrowRight className="h-4 w-4" /></span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
