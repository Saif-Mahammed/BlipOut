import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { MapPin, Search, ShoppingBag, Wallet, ChevronDown, Phone } from "lucide-react";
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
  const homePath = role === "thela_vendor" ? "/thela" : role === "store_owner" ? "/store" : "/shop";
  return (
    <Link to={homePath} data-testid="logo-link" className="notranslate flex shrink-0 items-center gap-2">
      <img src="/blipout-twa-192.png" alt="" className="h-8 w-8 rounded-lg object-cover" />
      <span className="hidden font-display text-lg font-semibold tracking-tight text-slate-900 sm:inline">BlipOut</span>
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
      const saved = await api.updateProfile({ fullName: name });
      const session = await api.session().catch(() => null);
      updateUser({ ...(pickUser(session) || pickUser(saved) || {}), name, fullName: name });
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
      <div className="flex shrink-0 items-center gap-1">
        <Link to="/login" data-testid="header-login-link" className="hidden h-10 items-center rounded-xl px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors sm:inline-flex">Sign in</Link>
        <Link to="/login?mode=signup" data-testid="header-signup-link" className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-xl border border-slate-900 px-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-900 hover:text-white transition-colors sm:px-3">Sign up</Link>
      </div>
    );
  const label = user?.name || user?.phone || user?.mobile || "Account";
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="account-menu-trigger" className={`${["store_owner", "thela_vendor"].includes(role) ? "inline-flex" : "hidden md:inline-flex"} h-10 max-w-[190px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 hover:border-slate-300 sm:px-3`}>
        <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">{String(label)[0]?.toUpperCase()}</span>
        <span className="hidden truncate sm:inline">{label}</span>
        <ChevronDown className="h-3.5 w-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl">
        <DropdownMenuLabel className="truncate text-xs font-normal text-slate-500">{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!(["store_owner", "thela_vendor"].includes(role)) && <DropdownMenuItem data-testid="menu-orders" onClick={() => nav("/orders")}>Orders</DropdownMenuItem>}
        {!(["store_owner", "thela_vendor"].includes(role)) && <DropdownMenuItem data-testid="menu-wallet" onClick={() => { setTopupOpen(true); }}>Wallet</DropdownMenuItem>}
        <DropdownMenuItem data-testid="menu-support" onClick={() => nav("/account#support")}>Help &amp; support</DropdownMenuItem>
        {role === "thela_vendor" && <DropdownMenuItem data-testid="menu-thela-console" onClick={() => nav("/thela")}>Thela Workspace</DropdownMenuItem>}
        {role === "store_owner" && <DropdownMenuItem data-testid="menu-store-console" onClick={() => nav("/store")}>Store Console</DropdownMenuItem>}
        <DropdownMenuItem data-testid="menu-edit-name" onClick={() => { setNameDraft(user?.name || ""); setNameOpen(true); }}>Edit name</DropdownMenuItem>
        <DropdownMenuItem data-testid="menu-account" onClick={() => nav("/account")}>Account settings</DropdownMenuItem>
        <DropdownMenuItem data-testid="menu-signout" onClick={() => { signOut(); nav("/"); }} className="text-rose-600">Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={nameOpen} onOpenChange={setNameOpen}>
      <DialogContent className="rounded-2xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Account name</DialogTitle>
          <DialogDescription>This name appears on your BlipOut account.</DialogDescription>
        </DialogHeader>
        <form onSubmit={saveName} className="space-y-3">
          <input autoFocus data-testid="account-name-input" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} maxLength={120} className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 outline-none focus:border-indigo-500" placeholder="Your name" />
          <button type="submit" data-testid="account-name-save" disabled={savingName || nameDraft.trim().length < 2} className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-50">{savingName ? "Saving…" : "Save name"}</button>
        </form>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default function TopBar() {
  const { location, setLocationOpen, search, setSearch, count, total, setCartOpen, wallet, setTopupOpen } = useShop();
  const { isAuthed, role } = useAuth();
  const isStoreOwner = ["store_owner", "thela_vendor"].includes(role);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [ariaOpen, setAriaOpen] = useState(false);
  const showSearch = !isStoreOwner && pathname === "/shop";
  return (
    <header data-testid="top-bar" className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-6 lg:px-8">
        <Logo />
        {!isStoreOwner && <button data-testid="location-picker-btn" onClick={() => setLocationOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-1 py-1.5 text-left hover:bg-slate-100 transition-colors sm:gap-2 sm:px-2">
          <MapPin className="h-4 w-4 shrink-0 text-slate-900" />
          <span className="min-w-0">
            <span className="block whitespace-nowrap text-[10px] font-medium uppercase tracking-wider text-slate-500">Within 10 km</span>
            <span data-testid="location-label" className="block max-w-[calc(100vw-230px)] truncate text-sm font-semibold text-slate-900 sm:max-w-[220px]">{location?.label || "Set location"}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        </button>}

        {isStoreOwner && <span className="ml-1 hidden whitespace-nowrap text-sm font-semibold text-slate-700 min-[400px]:inline sm:ml-4">{role === "thela_vendor" ? "Thela workspace" : "Store console"}</span>}

        {!isStoreOwner && <nav className="ml-2 hidden items-center gap-1 lg:flex">
          {navLinksFor(role).map(([to, l]) => (
            <NavLink key={to} to={to} end data-testid={`nav-${l.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${isActive ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:text-slate-900"}`}>{l}</NavLink>
          ))}
        </nav>}

        {!isStoreOwner && <label className="mx-2 hidden h-10 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-400 focus-within:bg-white transition-colors md:flex">
          <Search className="h-4 w-4 text-slate-400" />
          <input data-testid="search-input" value={search} onChange={(e) => { setSearch(e.target.value); nav("/shop"); }} placeholder="Search products"
            className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
        </label>}

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!isStoreOwner && isAuthed && (
            <button data-testid="wallet-badge" onClick={() => setTopupOpen(true)} aria-label="Wallet balance"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-sm sm:px-3 font-semibold text-slate-900 hover:border-slate-300 transition-colors">
              <Wallet className="h-4 w-4 text-slate-500" /><span className="tabular-nums">{wallet === null ? "—" : inr(wallet)}</span>
            </button>
          )}
          {!isStoreOwner && <button data-testid="cart-btn" onClick={() => setCartOpen(true)} aria-label="Open cart"
            className="relative hidden h-10 items-center gap-2 lg:inline-flex rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors">
            <ShoppingBag className="h-4 w-4" />
            {count > 0 ? <span data-testid="cart-count" className="tabular-nums">{count} · {inr(total)}</span> : <span className="hidden sm:inline">Cart</span>}
          </button>}
          {isAuthed && (
            <button
              type="button"
              data-testid="call-aria-btn"
              onClick={() => setAriaOpen(true)}
              aria-label="Call Aria"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8CBB8] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#1C1915] hover:bg-[#EFE8DC] sm:px-3"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-700" />
              <span className="hidden sm:inline">Call Aria</span>
            </button>
          )}
          <LangSwitch />
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
      {showSearch && <div className="flex items-center gap-2 px-4 pb-3 md:hidden">
        <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input data-testid="search-input-mobile" value={search} onChange={(e) => { setSearch(e.target.value); nav("/shop"); }} placeholder="Search products"
            className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400" />
        </label>
      </div>}
      <AriaCallModal open={ariaOpen} onOpenChange={setAriaOpen} />
    </header>
  );
}
