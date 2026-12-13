import { useEffect, useMemo, useState } from "react";
import { MapPin, Wifi, RefreshCw, LayoutGrid, Clock, Bike, Store as StoreIcon, ShoppingBasket, Cross, Croissant, Apple, Package, Radio, ShoppingBag, Heart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import useNearbyStores from "@/lib/useNearbyStores";
import ThelaItems from "@/components/ThelaItems";
import { useRegion } from "@/lib/region";
import { Skeleton } from "@/components/ui/skeleton";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toProduct, todaysSpecials } from "@/lib/normalize";
import { StoreCard, ProductCard } from "@/components/Cards";
import StoreMap from "@/components/StoreMap";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

const useDebounced = (v, ms = 300) => {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
};

const useFetch = (fn, deps, enabled = true) => {
  const [state, setState] = useState({ loading: enabled, error: null, data: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) { setState({ loading: false, error: null, data: null }); return; }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => live && setState({ loading: false, error: null, data }))
      .catch((e) => live && setState({ loading: false, error: errorMessage(e), data: null }));
    return () => { live = false; };
  }, [...deps, tick, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, retry: () => setTick((t) => t + 1) };
};

const Chip = ({ active, onClick, children, testid, icon: Icon }) => (
  <button data-testid={testid} onClick={onClick}
    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium active:scale-[0.97] transition-[background-color,color,border-color,transform] ${active ? "bg-slate-900 text-white shadow-[0_6px_16px_-6px_rgba(15,23,42,.5)]" : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"}`}>
    {Icon && <Icon className="h-4 w-4" />}{children}
  </button>
);

const QUICK = [
  ["all", "All", LayoutGrid, () => true],
  ["favs", "Favourites", Heart, (s, favs) => favs.includes(s.id)],
  ["shops", "Shops", StoreIcon, (s) => s.vendorType !== "thela"],
  ["thelas", "Street carts", Radio, (s) => s.vendorType === "thela"],
  ["open", "Open Now", Clock, (s) => s.isOpen],
  ["delivery", "Store-arranged", Bike, (s) => s.deliveryEnabled],
  ["pickup", "Pickup", ShoppingBag, (s) => s.pickupEnabled !== false],
];
const CATS = [
  ["groceries", "Groceries", ShoppingBasket, ["grocer", "kirana", "supermarket"]],
  ["pharmacy", "Pharmacy", Cross, ["pharm", "medic", "chemist", "health"]],
  ["bakery", "Bakery", Croissant, ["bake", "bread", "cake"]],
  ["produce", "Fresh Produce", Apple, ["fresh", "produce", "fruit", "veg"]],
  ["essentials", "Daily Essentials", Package, ["essential", "daily", "household", "dairy"]],
];
const inCat = (text, id) => !!text && CATS.find((c) => c[0] === id)[3].some((k) => String(text).toLowerCase().includes(k));

const Section = ({ title, meta, children }) => (
  <section className="mt-10">
    <div className="mb-4 flex items-baseline justify-between">
      <h2 className="text-base font-semibold tracking-tight text-slate-900 md:text-lg">{title}</h2>
      {meta && <span className="text-xs text-slate-500">{meta}</span>}
    </div>
    {children}
  </section>
);

export default function Home() {
  const nav = useNavigate();
  const { location, setLocationOpen, search, favs, pushNote } = useShop();
  const region = useRegion();
  const q = useDebounced(search.trim());
  const [category, setCategory] = useState("all");
  const [quick, setQuick] = useState("all");
  const [view, setView] = useState("list");
  const center = useMemo(() => (location?.lat != null ? { lat: location.lat, lng: location.lng } : null), [location?.lat, location?.lng]);
  const hasLoc = location?.lat != null;

  const stores = useNearbyStores();
  const products = useFetch(() => api.products({ q: q || undefined }).then((d) => asList(d, "products").map(toProduct)), [q], hasLoc && stores.data?.length > 0);

  useEffect(() => {
    (stores.data || []).filter((s) => favs.includes(s.id)).forEach((s) => {
      const sp = todaysSpecials(s);
      if (sp.length) pushNote({ id: `sp-${s.id}-${s.specialsUpdatedAt || new Date().toDateString()}`, kind: "special", storeId: s.id, title: `${s.name} posted today's menu`, body: sp.slice(0, 3).map((x) => x.name).join(" · "), link: `/s/${s.id}` });
    });
  }, [stores.data, favs, pushNote]);

  const storeMap = useMemo(() => Object.fromEntries((stores.data || []).map((s) => [s.id, s])), [stores.data]);
  const shownStores = useMemo(() => {
    const test = QUICK.find((x) => x[0] === quick)[3];
    return (stores.data || []).filter((s) => test(s, favs) && (category === "all" || inCat(s.category, category)))
      .sort((a, b) => favs.includes(b.id) - favs.includes(a.id));
  }, [stores.data, quick, category, favs]);
  const nearby = useMemo(() => (products.data || []).filter((p) => !p.storeId || storeMap[p.storeId]), [products.data, storeMap]);
  const visible = category === "all" ? nearby : nearby.filter((p) => inCat(p.category, category));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-36 pt-4 sm:px-6 lg:px-8 lg:pb-24">
      <div data-testid="quick-filters" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {QUICK.map(([k, l, Icon]) => <Chip key={k} testid={`quick-${k}`} icon={Icon} active={quick === k} onClick={() => setQuick(k)}>{l}</Chip>)}
        <span className="mx-1 my-1.5 w-px shrink-0 bg-slate-200" />
        {CATS.map(([k, l, Icon]) => <Chip key={k} testid={`category-${k}`} icon={Icon} active={category === k} onClick={() => setCategory(category === k ? "all" : k)}>{l}</Chip>)}
      </div>

      <div className="mt-8 max-w-2xl">
        <p data-testid="region-greet" className="notranslate mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">{region.greet} · {region.badge}{region.city ? ` · ${region.city}` : ""}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">Discover local stores around you.</h1>
        <p className="mt-3 text-sm text-slate-500 sm:text-base">Browse nearby neighborhood shops, check availability, and get directions. Choose pickup or ask a store about delivery it arranges itself.</p>
      </div>

      {!hasLoc ? (
        <div data-testid="location-required" className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-slate-200 bg-white shadow-card p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100"><MapPin className="h-5 w-5 text-slate-900" /></span>
            <div>
              <p className="font-semibold text-slate-900">Where should we deliver?</p>
              <p className="text-sm text-slate-500">Set your location to see stores near you.</p>
            </div>
          </div>
          <Btn data-testid="set-location-cta" onClick={() => setLocationOpen(true)}>Set location</Btn>
        </div>
      ) : (
        <>
          <Section title="Stores near you" meta={stores.data?.length > 0 && (
            <span className="inline-flex rounded-full bg-slate-100 p-0.5">
              {["list", "map"].map((v) => (
                <button key={v} data-testid={`view-${v}`} onClick={() => setView(v)} className={`h-7 rounded-full px-3 text-xs font-semibold capitalize transition-colors ${view === v ? "bg-white text-slate-900 shadow-card" : "text-slate-500"}`}>{v}</button>
              ))}
            </span>
          )}>
            {stores.loading ? (
              <div className="flex gap-4 overflow-hidden">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] w-72 shrink-0 rounded-2xl bg-slate-200/70 sm:w-80" />)}</div>
            ) : stores.error || !stores.data?.length ? (
              <div data-testid="stores-offline" className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white shadow-card px-6 py-12 text-center">
                <span className="relative grid h-10 w-10 place-items-center rounded-full bg-slate-100">{stores.error ? <Wifi className="h-5 w-5 text-slate-500" /> : <StoreIcon className="h-5 w-5 text-slate-500" />}</span>
                <p className="mt-4 text-sm font-semibold text-slate-900">{stores.error ? "Can't reach BlipOut right now" : "No stores near this location yet"}</p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">{stores.error ? "Check your connection and try again." : "Try another area — new shops and street carts join every week."}</p>
                {stores.error ? <Btn data-testid="stores-retry-btn" onClick={stores.reload} className="mt-5 h-10"><RefreshCw className="h-4 w-4" />Retry</Btn> : <Btn data-testid="change-location-btn" onClick={() => setLocationOpen(true)} className="mt-5 h-10"><MapPin className="h-4 w-4" />Change location</Btn>}
              </div>
            ) : !shownStores.length ? (
              <EmptyState testid="stores-filter-empty" title={quick === "favs" ? "No favourites yet" : "No stores match these filters"} text={quick === "favs" ? "Tap the heart on any shop or street cart to save it here." : undefined} action={<button data-testid="clear-filters-btn" onClick={() => { setQuick("all"); setCategory("all"); }} className="mt-4 text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">Clear filters</button>} />
            ) : view === "map" ? (
              <StoreMap center={center} stores={shownStores} onBrowse={(id) => nav(`/s/${id}`)} />
            ) : (
              <div data-testid="store-list" className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-3 pt-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
                {shownStores.map((s) => <StoreCard key={s.id} s={s} fullWidth={shownStores.length === 1} />)}
              </div>
            )}
          </Section>

          <ThelaItems thelas={shownStores.filter((s) => s.vendorType === "thela")} q={q} onReserved={stores.reload} />

          {stores.data?.length > 0 && (
          <Section title={q ? `Results for “${q}”` : "Popular nearby"} meta={products.data && `${visible.length} items`}>
            {products.loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl bg-slate-200/70" />)}</div>
            ) : products.error ? (
              <ErrorState testid="products-error" message={products.error} onRetry={products.retry} />
            ) : !visible.length ? (
              <EmptyState testid="products-empty" title="No products found" text={q ? "Try a different search." : "This store hasn't listed products yet."} />
            ) : (
              <div data-testid="product-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                {visible.map((p) => <ProductCard key={p.id} p={p} store={storeMap[p.storeId]} />)}
              </div>
            )}
          </Section>
          )}
        </>
      )}
    </div>
  );
}
