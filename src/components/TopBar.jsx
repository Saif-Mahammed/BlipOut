import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { MapPin, Search, ShoppingBag, Wallet, ChevronDown, Phone, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useShop } from "@/context/ShopContext";
import { useAuth, navLinksFor } from "@/context/AuthContext";
import { inr, pickUser } from "@/lib/normalize";
import { api, errorMessage } from "@/lib/api";
import LangSwitch from "@/components/LangSwitch";
import NotificationBell from "@/components/NotificationBell";
import AriaCallModal from "@/components/AriaCallModal";
import { toast } from "sonner";

export const Logo = () => {
  const { role } = useAuth();
  const homePath = role === "thela_vendor" ? "/thela" : role === "store_owner" ? "/store" : role === "local_mobility_provider" ? "/delivery" : role === "admin" ? "/admin" : "/shop";
  return (
    <Link to={homePath} data-testid="logo-link" className="notranslate flex shrink-0 items-center gap-2">
      <img src="/blipout-twa-192.png" alt="" className="h-9 w-9 rounded-xl object-cover ring-1 ring-[#E5DDD0]" />
      <span className="hidden font-display text-lg font-semibold tracking-tight text-[#1C1915] sm:inline">BlipOut</span>
    </Link>
  );
};

const AccountMenu = () => {
  const { isAuthed, user, role, signOut, updateUser } = useAuth();
  const { setTopupOpen } = useShop();
  const nav = useNavigate();
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const saveName = async (event) => {
    event.preventDefault();
    const name = nameDraft.trim();
    if (name.length < 2 || savingName) return;
    setSavingName(true);
    try {
      const saved = await api.updateProfile({ fullName: name, name });
      const session = await api.session().catch(() => null);
      updateUser({ ...(pickUser(session) || pickUser(saved) || {}), name, fullName: name, full_name: name });
      setNameOpen(false);
      toast.success("Name updated");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingName(false);
    }
  };
  if (!isAuthed)
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <Link to="/login" data-testid="header-login-link" className="hidden h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#1C1915] transition-colors hover:bg-[#F3EEE6] sm:inline-flex">Sign in</Link>
        <Link to="/login?mode=signup" data-testid="header-signup-link" className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-[#1C1915] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#332D26]">Sign up</Link>
      </div>
    );
  const label = user?.name || user?.phone || user?.mobile || "Account";
  const isStaffOrSeller = ["store_owner", "thela_vendor", "local_mobility_provider", "admin"].includes(role);
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="account-menu-trigger" className={`${isStaffOrSeller ? "inline-flex" : "hidden md:inline-flex"} h-11 max-w-[190px] items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-white px-2.5 text-sm font-medium text-[#1C1915] hover:border-[#D8CBB8] sm:px-3`}>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#1C1915] text-[11px] font-semibold text-[#FAF7F2]">{String(label)[0]?.toUpperCase()}</span>
        <span className="hidden truncate sm:inline">{label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5C544B]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl border-[#E5DDD0]">
        <DropdownMenuLabel className="truncate text-xs font-normal text-[#5C544B]">{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!isStaffOrSeller && <DropdownMenuItem data-testid="menu-orders" onClick={() => nav("/orders")}>Orders</DropdownMenuItem>}
        {!isStaffOrSeller && <DropdownMenuItem data-testid="menu-wallet" onClick={() => { setTopupOpen(true); }}>Wallet</DropdownMenuItem>}
        <DropdownMenuItem data-testid="menu-support" onClick={() => nav("/account/support")}>Help &amp; support</DropdownMenuItem>
        {role === "thela_vendor" && <DropdownMenuItem data-testid="menu-thela-console" onClick={() => nav("/thela")}>Thela Workspace</DropdownMenuItem>}
        {role === "store_owner" && <DropdownMenuItem data-testid="menu-store-console" onClick={() => nav("/store")}>Store Console</DropdownMenuItem>}
        {role === "local_mobility_provider" && <DropdownMenuItem data-testid="menu-delivery-console" onClick={() => nav("/delivery")}>Deliveries</DropdownMenuItem>}
        {role === "admin" && <DropdownMenuItem data-testid="menu-admin-console" onClick={() => nav("/admin")}>Admin Console</DropdownMenuItem>}
        <DropdownMenuItem data-testid="menu-edit-name" onClick={() => { setNameDraft(user?.name || ""); setNameOpen(true); }}>Edit name</DropdownMenuItem>
        <DropdownMenuItem data-testid="menu-account" onClick={() => nav("/account")}>Account settings</DropdownMenuItem>
        <DropdownMenuItem data-testid="menu-signout" onClick={() => { signOut(); nav("/"); }} className="text-rose-600">Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={nameOpen} onOpenChange={setNameOpen}>
      <DialogContent className="rounded-2xl border-[#E5DDD0] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Account name</DialogTitle>
          <DialogDescription>This name appears on your BlipOut account.</DialogDescription>
        </DialogHeader>
        <form onSubmit={saveName} className="space-y-3">
          <input autoFocus data-testid="account-name-input" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} maxLength={120} className="h-11 w-full rounded-xl border border-[#E5DDD0] px-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C]" placeholder="Your name" />
          <button type="submit" data-testid="account-name-save" disabled={savingName || nameDraft.trim().length < 2} className="h-11 w-full rounded-xl bg-[#1C1915] text-sm font-semibold text-white hover:bg-[#332D26] disabled:opacity-50">{savingName ? "Saving…" : "Save name"}</button>
        </form>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default function TopBar() {
  const { location, setLocationOpen, search, setSearch, count, total, setCartOpen, wallet, setTopupOpen } = useShop();
  const { isAuthed, role } = useAuth();
  const isStaffOrSeller = ["store_owner", "thela_vendor", "local_mobility_provider", "admin"].includes(role);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [ariaOpen, setAriaOpen] = useState(false);
  const showSearch = !isStaffOrSeller && pathname === "/shop";
  const consoleTitle = role === "thela_vendor"
    ? "Thela workspace"
    : role === "local_mobility_provider"
      ? "Delivery console"
      : role === "admin"
        ? "Admin console"
        : "Store console";
  return (
    <header data-testid="top-bar" className="sticky top-0 z-40 border-b border-[#E5DDD0] bg-[#FAF7F2]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-1.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
        <Logo />
        {!isStaffOrSeller && <button type="button" data-testid="location-picker-btn" onClick={() => setLocationOpen(true)}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-1 rounded-xl px-1 py-1 text-left transition-colors hover:bg-[#F3EEE6] sm:gap-2 sm:px-2 md:flex-initial">
          <MapPin className="h-4 w-4 shrink-0 text-[#7C5E3C]" />
          <span className="min-w-0 flex-1">
            <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-[#7D7263]">Within 10 km</span>
            <span data-testid="location-label" className="block truncate text-sm font-semibold text-[#1C1915] sm:max-w-[200px]">{location?.label || "Set location"}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7D7263]" />
        </button>}

        {isStaffOrSeller && <span className="ml-1 truncate text-sm font-semibold text-[#1C1915] sm:ml-3">{consoleTitle}</span>}

        {!isStaffOrSeller && <nav className="ml-2 hidden items-center gap-1 lg:flex">
          {navLinksFor(role).map(([to, l]) => (
            <NavLink key={to} to={to} end data-testid={`nav-${l.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) => `rounded-xl px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-[#F3EEE6] text-[#1C1915]" : "text-[#5C544B] hover:text-[#1C1915]"}`}>{l}</NavLink>
          ))}
        </nav>}

        {!isStaffOrSeller && <label className="mx-2 hidden h-11 flex-1 items-center gap-2 rounded-xl border border-[#E5DDD0] bg-white px-3 transition-colors focus-within:border-[#7C5E3C] md:flex">
          <Search className="h-4 w-4 shrink-0 text-[#7D7263]" />
          <input data-testid="search-input" value={search} onChange={(e) => { setSearch(e.target.value); nav("/shop"); }} placeholder="Search stores & products"
            className="w-full bg-transparent text-sm text-[#1C1915] outline-none placeholder:text-[#A89C8B]" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#7D7263] hover:bg-[#F3EEE6] hover:text-[#1C1915]"><X className="h-3.5 w-3.5" /></button>}
        </label>}

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {!isStaffOrSeller && isAuthed && (
            <button type="button" data-testid="wallet-badge" onClick={() => setTopupOpen(true)} aria-label="Wallet balance"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-white px-2.5 text-xs font-semibold text-[#1C1915] transition-colors hover:border-[#7C5E3C] sm:px-3 sm:text-sm">
              <Wallet className="h-4 w-4 shrink-0 text-[#7C5E3C]" /><span className="tabular-nums">{wallet === null ? "—" : inr(wallet)}</span>
            </button>
          )}
          {!isStaffOrSeller && <button type="button" data-testid="cart-btn" onClick={() => setCartOpen(true)} aria-label="Open cart"
            className="relative hidden h-11 items-center gap-2 rounded-xl bg-[#1C1915] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#332D26] lg:inline-flex">
            <ShoppingBag className="h-4 w-4" />
            {count > 0 ? <span data-testid="cart-count" className="tabular-nums">{count} · {inr(total)}</span> : <span className="hidden sm:inline">Cart</span>}
          </button>}
          {isAuthed && !["admin"].includes(role) && (
            <button
              type="button"
              data-testid="call-aria-btn"
              onClick={() => setAriaOpen(true)}
              aria-label="Call Aria"
              className="inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-xl border border-[#D8CBB8] bg-white text-xs font-semibold text-[#1C1915] hover:bg-[#F3EEE6] sm:w-auto sm:px-3"
            >
              <Phone className="h-4 w-4 shrink-0 text-emerald-700" />
              <span className="hidden sm:inline">Call Aria</span>
            </button>
          )}
          <LangSwitch />
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
      {showSearch && <div className="flex items-center gap-2 px-3 pb-3 md:hidden">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-[#E5DDD0] bg-white px-3 shadow-sm focus-within:border-[#7C5E3C]">
          <Search className="h-4 w-4 shrink-0 text-[#7D7263]" />
          <input data-testid="search-input-mobile" value={search} onChange={(e) => { setSearch(e.target.value); nav("/shop"); }} placeholder="Search stores & products"
            className="w-full bg-transparent text-sm text-[#1C1915] outline-none placeholder:text-[#A89C8B]" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#7D7263] hover:bg-[#F3EEE6]"><X className="h-4 w-4" /></button>}
        </label>
      </div>}
      <AriaCallModal open={ariaOpen} onOpenChange={setAriaOpen} />
    </header>
  );
}
