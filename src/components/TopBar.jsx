import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { MapPin, Search, ShoppingBag, ShoppingCart, Wallet, ChevronDown, ChevronRight, X, Mic, MicOff, LayoutGrid, Home, Package, Users, LifeBuoy, User, Store, MessageSquare, Bike, Shield, Radio } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useShop } from "@/context/ShopContext";
import { useAuth } from "@/context/AuthContext";
import { inr, pickUser } from "@/lib/normalize";
import { api, errorMessage } from "@/lib/api";
import LangSwitch from "@/components/LangSwitch";
import NotificationBell from "@/components/NotificationBell";
import { getLangMeta, getSavedLanguage } from "@/lib/languages";
import { toast } from "sonner";

export const Logo = () => {
  const { role } = useAuth();
  const homePath = role === "thela_vendor" ? "/thela" : role === "store_owner" ? "/store" : role === "local_mobility_provider" ? "/delivery" : role === "admin" ? "/admin" : "/shop";
  return (
    <Link to={homePath} aria-label="BlipOut home" data-testid="logo-link" className="notranslate flex shrink-0 items-center gap-2 rounded-md px-1 py-1 hover:ring-1 hover:ring-[#F7F8F7]/40">
      <img src="/blipout-twa-192.png" alt="" className="h-8 w-8 rounded-md object-cover ring-1 ring-[#F7F8F7]/20" />
      <span className="hidden font-display text-lg font-bold tracking-tight text-[#F7F8F7] sm:inline">BlipOut</span>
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
        <Link to="/login" data-testid="header-login-link" className="hidden h-10 items-center rounded-md px-3 text-xs font-semibold text-[#F7F8F7] hover:ring-1 hover:ring-[#F7F8F7]/40 sm:inline-flex">Sign in</Link>
        <Link to="/login?mode=signup" data-testid="header-signup-link" className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-md bg-[#E59500] px-3.5 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200]">Sign up</Link>
      </div>
    );
  const label = user?.name || user?.phone || user?.mobile || "Account";
  const firstName = String(label).split(/\s+/)[0];
  const isStaffOrSeller = ["store_owner", "thela_vendor", "local_mobility_provider", "admin"].includes(role);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger data-testid="account-menu-trigger" className={`${isStaffOrSeller ? "inline-flex" : "hidden md:inline-flex"} h-11 max-w-[180px] items-center gap-1.5 rounded-md px-2.5 text-left text-[#F7F8F7] hover:ring-1 hover:ring-[#F7F8F7]/40`}>
          <span className="min-w-0">
            <span className="block text-[10px] leading-tight text-[#CFD6D4]">Hello, {firstName}</span>
            <span className="block truncate text-xs font-bold leading-tight">Account &amp; Lists</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#CFD6D4]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52 rounded-lg border-[#CFD6D4] bg-[#F7F8F7] shadow-card-hover">
          <DropdownMenuLabel className="truncate text-xs font-normal text-[#4E5659]">{label}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {!isStaffOrSeller && <DropdownMenuItem data-testid="menu-orders" onClick={() => nav("/orders")}>Your Orders</DropdownMenuItem>}
          {!isStaffOrSeller && <DropdownMenuItem data-testid="menu-wallet" onClick={() => { setTopupOpen(true); }}>Wallet</DropdownMenuItem>}
          <DropdownMenuItem data-testid="menu-support" onClick={() => nav("/account/support")}>Help &amp; support</DropdownMenuItem>
          {role === "thela_vendor" && <DropdownMenuItem data-testid="menu-thela-console" onClick={() => nav("/thela")}>Thela Workspace</DropdownMenuItem>}
          {role === "store_owner" && <DropdownMenuItem data-testid="menu-store-console" onClick={() => nav("/store")}>Store Console</DropdownMenuItem>}
          {role === "local_mobility_provider" && <DropdownMenuItem data-testid="menu-delivery-console" onClick={() => nav("/delivery")}>Deliveries</DropdownMenuItem>}
          {role === "admin" && <DropdownMenuItem data-testid="menu-admin-console" onClick={() => nav("/admin")}>Admin Console</DropdownMenuItem>}
          <DropdownMenuItem data-testid="menu-edit-name" onClick={() => { setNameDraft(user?.name || ""); setNameOpen(true); }}>Edit name</DropdownMenuItem>
          <DropdownMenuItem data-testid="menu-account" onClick={() => nav("/account")}>Account settings</DropdownMenuItem>
          <DropdownMenuItem data-testid="menu-signout" onClick={() => { signOut(); nav("/"); }} className="text-[#B4233C]">Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={nameOpen} onOpenChange={setNameOpen}>
        <DialogContent className="rounded-xl border-[#CFD6D4] bg-[#F7F8F7] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Account name</DialogTitle>
            <DialogDescription>This name appears on your BlipOut account.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveName} className="space-y-3">
            <input autoFocus data-testid="account-name-input" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} maxLength={120} className="h-11 w-full rounded-lg border border-[#BCC5C2] bg-[#E8ECEB] px-3 text-base text-[#22252A] outline-none focus:border-[#E59500] focus:ring-2 focus:ring-[#E59500]/25 sm:text-sm" placeholder="Your name" />
            <button type="submit" data-testid="account-name-save" disabled={savingName || nameDraft.trim().length < 2} className="h-11 w-full rounded-lg bg-[#E59500] text-sm font-bold text-[#22252A] hover:bg-[#C98200] disabled:opacity-50">{savingName ? "Saving…" : "Save name"}</button>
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
  const { pathname, search: urlSearch } = useLocation();
  const currentUrl = `${pathname}${urlSearch}`;
  const navScrollRef = useRef(null);
  const [hasMoreRight, setHasMoreRight] = useState(false);

  const navItems = role === "store_owner"
    ? [
      ["/store", "Orders", Package],
      ["/store?tab=messages", "Messages", MessageSquare],
      ["/store?tab=delivery", "Delivery", Bike],
      ["/store?tab=storefront", "Storefront", Store],
      ["/store?tab=catalog", "Products", ShoppingBag],
      ["/store?tab=settlements", "Payouts", Wallet],
      ["/account/support", "Support", LifeBuoy],
      ["/account", "Account", User],
    ]
    : role === "thela_vendor"
      ? [
        ["/thela", "Reservations", Package],
        ["/thela?tab=stock", "Stock", ShoppingBag],
        ["/thela?tab=messages", "Messages", MessageSquare],
        ["/thela?tab=map", "Live Map", MapPin],
        ["/account/support", "Support", LifeBuoy],
        ["/account", "Account", User],
      ]
      : role === "local_mobility_provider"
        ? [
          ["/delivery", "Deliveries", Bike],
          ["/account/support", "Support", LifeBuoy],
          ["/account", "Account", User],
        ]
        : role === "admin"
          ? [
            ["/admin", "Admin", Shield],
            ["/account/support", "Support", LifeBuoy],
            ["/account", "Account", User],
          ]
          : [
            ["/shop", "Shop", Home],
            ["/categories", "Categories", LayoutGrid],
            ["/shop?filter=thelas", "Street Carts", null],
            ["/orders", "Orders", null],
            ["/community", "Community", null],
            ["/account/support", "Help & Support", null],
          ];

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return undefined;
    const update = () => {
      setHasMoreRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [navItems.length, pathname]);

  const isNavItemActive = (to) => {
    if (to === "/shop") return pathname === "/shop" && !urlSearch;
    if (to.includes("?")) return currentUrl === to;
    if (to === "/store" && pathname === "/store") return !urlSearch || urlSearch === "?tab=orders";
    if (to === "/thela" && pathname === "/thela") return !urlSearch || urlSearch === "?tab=reservations";
    return pathname === to || (to !== "/account" && pathname.startsWith(`${to}/`));
  };

  const [voiceSearching, setVoiceSearching] = useState(false);
  const showSearch = !isStaffOrSeller && (pathname === "/shop" || pathname === "/categories");
  const startVoiceSearch = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.info("Tap the Aria button to speak or type what you need.");
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = getLangMeta(getSavedLanguage("en")).speechLang;
      rec.interimResults = false;
      setVoiceSearching(true);
      rec.onresult = (ev) => {
        const spoken = String(ev.results?.[0]?.[0]?.transcript || "").trim();
        if (spoken) {
          setSearch(spoken);
          nav("/shop");
        }
        setVoiceSearching(false);
      };
      rec.onerror = () => setVoiceSearching(false);
      rec.onend = () => setVoiceSearching(false);
      rec.start();
    } catch {
      setVoiceSearching(false);
    }
  };
  const consoleTitle = role === "thela_vendor"
    ? "Thela workspace"
    : role === "local_mobility_provider"
      ? "Delivery console"
      : role === "admin"
        ? "Admin console"
        : "Store console";

  return (
    <header data-testid="top-bar" className="sticky top-0 z-40 shadow-sm">
      {/* Main Amazon-style Charcoal Top Bar */}
      <div className="bg-[#22252A] text-[#F7F8F7]">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5 lg:px-8">
          <Logo />
          {!isStaffOrSeller && (
            <button
              type="button"
              data-testid="location-picker-btn"
              data-aria-target="location-picker"
              onClick={() => setLocationOpen(true)}
              className="flex min-h-[42px] min-w-0 flex-1 items-center gap-1 rounded-md px-2 py-1 text-left hover:ring-1 hover:ring-[#F7F8F7]/40 md:flex-initial"
            >
              <MapPin className="h-4 w-4 shrink-0 text-[#E59500]" />
              <span className="min-w-0 flex-1">
                <span className="block whitespace-nowrap text-[10px] leading-tight text-[#CFD6D4]">Deliver to</span>
                <span data-testid="location-label" className="block truncate text-xs font-bold leading-tight text-[#F7F8F7] sm:max-w-[160px]">{location?.label?.replace(/^Current location \(.*\)$/i, "Current location") || "Set location"}</span>
              </span>
            </button>
          )}

          {isStaffOrSeller && (
            <span className="ml-1 inline-flex items-center gap-1.5 truncate text-sm font-semibold text-[#F7F8F7] sm:ml-2">
              {role === "thela_vendor" ? <Radio className="h-4 w-4 text-[#E59500]" /> : null}
              {consoleTitle}
            </span>
          )}

          {/* Desktop Amazon-style search bar with attached Amber search button */}
          {!isStaffOrSeller && (
            <div className="mx-2 hidden h-10 flex-1 overflow-hidden rounded-md bg-[#F7F8F7] ring-2 ring-transparent transition focus-within:ring-[#E59500] md:flex">
              <input
                data-testid="search-input"
                value={search}
                onChange={(e) => { setSearch(e.target.value); if (pathname !== "/shop") nav("/shop"); }}
                placeholder="Search BlipOut — groceries, shops, street carts & more"
                className="w-full bg-transparent px-3.5 text-sm text-[#22252A] outline-none placeholder:text-[#6D7578]"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-10 w-9 shrink-0 place-items-center text-[#6D7578] hover:text-[#22252A]">
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={startVoiceSearch}
                aria-label="Voice search"
                title="Speak to search"
                className={`grid h-10 w-9 shrink-0 place-items-center transition-colors ${voiceSearching ? "bg-[#C98200] text-[#22252A]" : "text-[#4E5659] hover:bg-[#DDE3E1]"}`}
              >
                {voiceSearching ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => nav("/shop")}
                aria-label="Search"
                className="grid h-10 w-12 shrink-0 place-items-center bg-[#E59500] text-[#22252A] hover:bg-[#C98200]"
              >
                <Search className="h-4.5 w-4.5" />
              </button>
            </div>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {!isStaffOrSeller && isAuthed && (
              <button
                type="button"
                data-testid="wallet-badge"
                onClick={() => setTopupOpen(true)}
                aria-label="Wallet balance"
                className="hidden h-10 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-[#F7F8F7] hover:ring-1 hover:ring-[#F7F8F7]/40 sm:inline-flex"
              >
                <Wallet className="h-4 w-4 shrink-0 text-[#E59500]" />
                <span className="tabular-nums">{wallet === null ? "—" : inr(wallet)}</span>
              </button>
            )}
            <div className="rounded-md [&_button]:text-[#F7F8F7] [&_button:hover]:bg-[#2E333A]">
              <LangSwitch />
            </div>
            <div className="rounded-md [&_button]:text-[#F7F8F7] [&_button:hover]:bg-[#2E333A]">
              <NotificationBell />
            </div>
            <AccountMenu />
            {!isStaffOrSeller && (
              <button
                type="button"
                data-testid="cart-btn"
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
                className="relative hidden h-10 items-center gap-2 rounded-md bg-[#E59500] px-3 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200] lg:inline-flex"
              >
                <ShoppingCart className="h-5 w-5" />
                {count > 0 ? <span data-testid="cart-count" className="tabular-nums">{count} · {inr(total)}</span> : <span>Cart</span>}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Search Bar inside Charcoal Header */}
        {showSearch && (
          <div className="px-3 pb-2.5 md:hidden">
            <div className="flex h-11 overflow-hidden rounded-md bg-[#F7F8F7] focus-within:ring-2 focus-within:ring-[#E59500]">
              <input
                data-testid="search-input-mobile"
                value={search}
                onChange={(e) => { setSearch(e.target.value); if (pathname !== "/shop") nav("/shop"); }}
                placeholder="Search BlipOut…"
                className="w-full bg-transparent px-3 text-base text-[#22252A] outline-none placeholder:text-[#6D7578]"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-11 w-9 shrink-0 place-items-center text-[#6D7578]">
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={startVoiceSearch}
                aria-label="Voice search"
                className={`grid h-11 w-10 shrink-0 place-items-center ${voiceSearching ? "bg-[#C98200] text-[#22252A]" : "text-[#4E5659]"}`}
              >
                {voiceSearching ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => nav("/shop")}
                aria-label="Search"
                className="grid h-11 w-11 shrink-0 place-items-center bg-[#E59500] text-[#22252A]"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slim Secondary Amazon-style Sub-Nav Bar */}
      <nav aria-label="Primary navigation" data-testid="primary-navbar" className={`relative bg-[#2E333A] text-[#F7F8F7] ${isStaffOrSeller ? "block" : "hidden lg:block"}`}>
        <div ref={navScrollRef} className={`no-scrollbar mx-auto flex max-w-7xl items-center gap-0.5 overflow-x-auto px-2 sm:px-5 lg:px-8 ${hasMoreRight ? "pr-10" : ""}`}>
          {navItems.map(([to, label, Icon]) => {
            const active = isNavItemActive(to);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
                data-aria-target={label === "Products" ? "store-catalog-tab" : label === "Orders" ? "store-orders-tab" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#22252A] font-semibold text-[#E59500]"
                    : "text-[#F7F8F7]/90 hover:ring-1 hover:ring-[#F7F8F7]/40"
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
        {hasMoreRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[#2E333A] via-[#2E333A]/90 to-transparent pl-6 pr-2" aria-hidden>
            <ChevronRight className="h-4 w-4 text-[#E59500]" />
          </div>
        )}
      </nav>
    </header>
  );
}
