import { NavLink } from "react-router-dom";
import { Home, Package, ShoppingBag, User, Users } from "lucide-react";
import { useShop } from "@/context/ShopContext";

const Tab = ({ to, icon: Icon, label, onClick, badge }) => {
  const cls = (active) => `relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-semibold transition-colors ${active ? "text-[#1C1915]" : "text-[#7D7263] hover:text-[#1C1915]"}`;
  const inner = (
    <>
      <Icon className="h-5 w-5" />
      {label}
      {badge > 0 && <span className="absolute right-[24%] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#1C1915] px-1 text-[10px] font-bold text-[#FAF7F2]">{badge}</span>}
    </>
  );
  return to ? (
    <NavLink to={to} end data-testid={`tab-${label.toLowerCase()}`} className={({ isActive }) => cls(isActive)}>{inner}</NavLink>
  ) : (
    <button type="button" data-testid={`tab-${label.toLowerCase()}`} onClick={onClick} className={cls(false)}>{inner}</button>
  );
};

export default function BottomTabs() {
  const { setCartOpen, count } = useShop();
  return (
    <nav data-testid="bottom-tabs" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[#E5DDD0] bg-[#FAF7F2]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <Tab to="/shop" icon={Home} label="Shop" />
      <Tab to="/community" icon={Users} label="Community" />
      <Tab to="/orders" icon={Package} label="Orders" />
      <Tab icon={ShoppingBag} label="Cart" onClick={() => setCartOpen(true)} badge={count} />
      <Tab to="/account" icon={User} label="Account" />
    </nav>
  );
}
