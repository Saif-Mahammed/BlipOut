import { Link } from "react-router-dom";
import { ChevronRight, MapPin, LifeBuoy, Users, Wallet, Heart, Clock, Package } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { CATEGORIES, STREET_CARTS_TILE } from "@/lib/categories";

export default function Categories() {
  const { user, isAuthed } = useAuth();
  const { location, setLocationOpen } = useShop();
  const firstName = (user?.name || user?.full_name || "").trim().split(/\s+/)[0] || "";

  return (
    <div data-testid="page-categories" className="mx-auto max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-8 lg:pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFD6D4] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#22252A]">
            {firstName ? `Shop for you, ${firstName}` : "Shop & Explore"}
          </h1>
          <p className="mt-0.5 text-sm text-[#4E5659]">
            Top categories, daily deals, and everything near your neighborhood.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLocationOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#BCC5C2] bg-[#E8ECEB] px-3.5 text-xs font-semibold text-[#22252A] hover:border-[#E59500] hover:bg-[#FDF3DC]"
        >
          <MapPin className="h-3.5 w-3.5 text-[#C98200]" />
          <span className="max-w-[160px] truncate">{location?.label || "Set location"}</span>
        </button>
      </div>

      {/* Featured Neighborhood Collections */}
      <section className="mt-6 grid gap-3.5 sm:grid-cols-2" aria-label="Featured collections">
        <Link
          to="/shop?cat=produce"
          data-testid="menu-produce-card"
          className="group flex items-center gap-4 overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-3.5 shadow-card transition-colors hover:border-[#E59500]"
        >
          <img
            src={CATEGORIES[1].image}
            alt="Fresh produce"
            className="h-24 w-24 shrink-0 rounded-lg object-cover ring-1 ring-[#CFD6D4]"
          />
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded bg-[#FDF3DC] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7A4E00] ring-1 ring-[#F0CE86]">
              Daily Fresh
            </span>
            <h2 className="mt-1.5 font-display text-lg font-semibold text-[#22252A]">{CATEGORIES[1].title}</h2>
            <p className="mt-0.5 text-xs text-[#4E5659]">{CATEGORIES[1].subtitle}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#6D7578] transition-transform group-hover:translate-x-0.5" />
        </Link>

        <Link
          to="/shop?filter=thelas"
          data-testid="menu-thelas-card"
          className="group flex items-center gap-4 overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-3.5 shadow-card transition-colors hover:border-[#E59500]"
        >
          <img
            src={STREET_CARTS_TILE.image}
            alt=""
            className="h-24 w-24 shrink-0 rounded-lg object-cover ring-1 ring-[#CFD6D4]"
          />
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded bg-[#DDE3E1] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#22252A]">
              Live Nearby
            </span>
            <h2 className="mt-1.5 font-display text-lg font-semibold text-[#22252A]">{STREET_CARTS_TILE.title}</h2>
            <p className="mt-0.5 text-xs text-[#4E5659]">{STREET_CARTS_TILE.subtitle}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#6D7578] transition-transform group-hover:translate-x-0.5" />
        </Link>
      </section>

      {/* Top Categories for You — Real Photo Grid */}
      <section className="mt-7" aria-label="Top categories for you">
        <div className="mb-3.5 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[#22252A]">Top categories for you</h2>
          <Link to="/shop" className="text-xs font-semibold text-[#7A4E00] hover:underline">
            Browse all
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              data-testid={`menu-cat-${cat.id}`}
              to={`/shop?cat=${cat.id}`}
              className="group overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] text-left shadow-card transition-all hover:border-[#E59500] hover:shadow-card-hover"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#DDE3E1]">
                <img
                  src={cat.image}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-[#22252A]">{cat.title}</p>
                  <p className="text-xs text-[#6D7578]">{cat.subtitle}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#6D7578] group-hover:text-[#7A4E00]" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Explore More — Clean Amazon-style rows */}
      <section className="mt-8 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        <div className="border-b border-[#CFD6D4] px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-[#22252A]">Explore more</h2>
        </div>
        <div className="grid divide-y divide-[#CFD6D4] sm:grid-cols-2 sm:divide-y-0">
          {[
            { to: "/shop?filter=open", icon: Clock, title: "Open right now", desc: "See shops serving right now" },
            { to: "/shop?filter=favs", icon: Heart, title: "Saved stores", desc: "Your favourite shops & carts" },
            { to: "/orders", icon: Package, title: "Your orders", desc: "Track deliveries, OTPs & receipts" },
            { to: "/community", icon: Users, title: "Neighborhood community", desc: "Updates & local posts" },
            ...(isAuthed ? [{ to: "/account/wallet", icon: Wallet, title: "Wallet & payouts", desc: "Balance & history" }] : []),
            { to: "/account/support", icon: LifeBuoy, title: "Help & support", desc: "Order help, refunds & care" },
          ].map(({ to, icon: Icon, title, desc }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-[64px] items-center gap-3.5 border-[#CFD6D4] px-5 py-3.5 transition-colors hover:bg-[#E8ECEB]/70 sm:border-b"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#DDE3E1] text-[#22252A]">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#22252A]">{title}</span>
                <span className="block text-xs text-[#6D7578]">{desc}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#6D7578]" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
