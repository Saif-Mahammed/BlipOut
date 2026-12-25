import { NavLink } from "react-router-dom";
import { Home, Package, ShoppingCart, User, LayoutGrid } from "lucide-react";
import { useShop } from "@/context/ShopContext";

const Tab = ({ to, icon: Icon, label }) => (
  <NavLink
    to={to}
    end={to === "/shop"}
    data-testid={`tab-${label.toLowerCase()}`}
    className="group relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 py-1.5 transition-colors"
  >
    {({ isActive }) => (
      <>
        <span
          className={`absolute top-0 h-[2.5px] w-8 rounded-b-sm transition-opacity ${
            isActive ? "bg-[#E59500] opacity-100" : "opacity-0"
          }`}
        />
        <Icon
          className={`h-[21px] w-[21px] transition-colors ${
            isActive ? "text-[#22252A]" : "text-[#6D7578] group-hover:text-[#22252A]"
          }`}
          strokeWidth={isActive ? 2.2 : 1.7}
        />
        <span
          className={`text-xs leading-none tracking-tight transition-colors ${
            isActive ? "font-semibold text-[#22252A]" : "font-medium text-[#6D7578]"
          }`}
        >
          {label}
        </span>
      </>
    )}
  </NavLink>
);

export default function BottomTabs() {
  const { count, cartOpen, setCartOpen } = useShop();
  return (
    <nav
      data-testid="bottom-tabs"
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-[#CFD6D4] bg-[#F7F8F7]/98 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(34,37,42,0.06)] backdrop-blur-md lg:hidden"
    >
      <Tab to="/shop" icon={Home} label="Home" />
      <Tab to="/orders" icon={Package} label="Orders" />
      <button
        type="button"
        data-testid="tab-cart"
        onClick={() => setCartOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={cartOpen}
        aria-label={count > 0 ? `Open cart, ${count} items` : "Open cart"}
        className="group relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 py-1.5"
      >
        <span
          className={`absolute top-0 h-[2.5px] w-8 rounded-b-sm transition-opacity ${
            cartOpen ? "bg-[#E59500] opacity-100" : "opacity-0"
          }`}
        />
        <span className="relative flex h-[21px] w-[24px] items-center justify-center text-[#353B3E] transition-transform group-active:scale-95">
          <ShoppingCart className="h-[21px] w-[21px]" strokeWidth={cartOpen ? 2.2 : 1.7} />
          {count > 0 && (
            <span
              data-testid="tab-cart-badge"
              className="absolute -right-1.5 -top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#E59500] px-1 text-[10px] font-bold leading-none text-[#22252A] tabular-nums ring-2 ring-[#F7F8F7]"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
        <span className="text-xs font-semibold leading-none tracking-tight text-[#22252A]">
          Cart
        </span>
      </button>
      <Tab to="/account" icon={User} label="Account" />
      <Tab to="/categories" icon={LayoutGrid} label="Categories" />
    </nav>
  );
}
