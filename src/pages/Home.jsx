import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { MapPin, Wifi, RefreshCw, Heart, Map as MapIcon, List, ChevronRight, Store as StoreIcon, X } from "lucide-react";
import useNearbyStores from "@/lib/useNearbyStores";
import ThelaItems from "@/components/ThelaItems";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toProduct, todaysSpecials } from "@/lib/normalize";
import { StoreCard, ProductCard } from "@/components/Cards";
import StoreMap from "@/components/StoreMap";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";
import BlipOutPromoBanner from "@/components/BlipOutPromoBanner";
import { CATEGORIES, DEFAULT_CATEGORY, classifyProduct, getCategoryById } from "@/lib/categories";

const useDebounced = (v, ms = 300) => {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
};

const useFetch = (fn, deps, enabled = true) => {
  const [state, setState] = useState({ loading: enabled, error: null, data: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setState({ loading: false, error: null, data: null });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => live && setState({ loading: false, error: null, data }))
      .catch((e) => live && setState({ loading: false, error: errorMessage(e), data: null }));
    return () => {
      live = false;
    };
  }, [...deps, tick, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, retry: () => setTick((t) => t + 1) };
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return { text: "Good morning", sub: "Fresh stock & open shops near you." };
  if (h >= 12 && h < 17) return { text: "Good afternoon", sub: "Everyday groceries & lunch picks nearby." };
  if (h >= 17 && h < 22) return { text: "Good evening", sub: "Local shops, evening snacks & live street carts." };
  return { text: "Still up?", sub: "Open shops & late-evening essentials near you." };
};

const STORE_FILTERS = [
  ["all", "All"],
  ["open", "Open now"],
  ["shops", "Shops"],
  ["thelas", "Street carts"],
  ["favs", "Saved"],
];

const STORE_TEST = {
  all: () => true,
  open: (s) => s.isOpen,
  shops: (s) => s.vendorType !== "thela",
  thelas: (s) => s.vendorType === "thela",
  favs: (s, favs) => favs.includes(s.id),
};

export default function Home() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { location, setLocationOpen, search, favs, pushNote } = useShop();
  const qRaw = search.trim();
  const q = qRaw.toLowerCase();
  const debouncedQ = useDebounced(qRaw);

  const paramFilter = params.get("filter") || "all";
  const paramCat = params.get("cat") || "all";

  const [view, setView] = useState("list");
  const listSectionRef = useRef(null);
  const center = useMemo(() => (location?.lat != null ? { lat: location.lat, lng: location.lng } : null), [location?.lat, location?.lng]);
  const hasLoc = location?.lat != null;

  const setFilter = (next) => {
    const p = new URLSearchParams(params);
    if (next === "all") p.delete("filter");
    else p.set("filter", next);
    setParams(p, { replace: true });
  };

  const setCat = (next) => {
    const p = new URLSearchParams(params);
    if (next === "all") p.delete("cat");
    else p.set("cat", next);
    setParams(p, { replace: true });
  };

  const clearFilters = () => setParams({}, { replace: true });

  const greeting = useMemo(() => getGreeting(), []);
  const firstName = useMemo(() => {
    const raw = user?.name || user?.full_name || user?.fullName || "";
    return raw.trim().split(/\s+/)[0] || "";
  }, [user]);

  const stores = useNearbyStores();
  const products = useFetch(
    () => api.products({ limit: 120, q: debouncedQ || undefined }).then((d) => asList(d, "products").map(toProduct)),
    [debouncedQ],
    hasLoc && (stores.data?.length || 0) > 0 && Boolean(params.get("cat") || debouncedQ),
  );

  useEffect(() => {
    (stores.data || []).filter((s) => favs.includes(s.id)).forEach((s) => {
      const sp = todaysSpecials(s);
      if (sp.length) {
        pushNote({
          id: `sp-${s.id}-${s.specialsUpdatedAt || new Date().toDateString()}`,
          kind: "special",
          storeId: s.id,
          title: `${s.name} posted today's menu`,
          body: sp.slice(0, 3).map((x) => x.name).join(" · "),
          link: `/s/${s.id}`,
        });
      }
    });
  }, [stores.data, favs, pushNote]);

  const storeMap = useMemo(() => Object.fromEntries((stores.data || []).map((s) => [s.id, s])), [stores.data]);

  const shownStores = useMemo(() => {
    const test = STORE_TEST[paramFilter] || STORE_TEST.all;
    return (stores.data || [])
      .filter((s) => test(s, favs))
      .filter((s) => !q || `${s.name} ${s.category || ""} ${s.address || ""}`.toLowerCase().includes(q))
      .sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)));
  }, [stores.data, paramFilter, favs, q]);

  const visibleProducts = useMemo(() => {
    const inStock = (products.data || []).filter((p) => {
      const qty = Number(p.stockQty ?? 0);
      return p.inStock && qty > 0;
    });
    const filtered = inStock.filter((p) => {
      if (!q) return true;
      return `${p.name} ${p.category || ""} ${p.description || ""} ${storeMap[p.storeId]?.name || ""}`.toLowerCase().includes(q);
    });

    const isSubscribed = (store) => Boolean(store?.isSponsored || String(store?.listingTier || "").toUpperCase() === "PRO_DISCOVERY");
    const rankProduct = (a, b) => {
      const sa = storeMap[a.storeId];
      const sb = storeMap[b.storeId];
      const favDiff = Number(favs.includes(b.storeId)) - Number(favs.includes(a.storeId));
      if (favDiff !== 0) return favDiff;
      const subDiff = Number(isSubscribed(sb)) - Number(isSubscribed(sa));
      if (subDiff !== 0) return subDiff;
      const openDiff = Number(Boolean(sb?.isOpen)) - Number(Boolean(sa?.isOpen));
      if (openDiff !== 0) return openDiff;
      const da = sa?.distance != null && Number.isFinite(Number(sa.distance)) ? Number(sa.distance) : Number.POSITIVE_INFINITY;
      const db = sb?.distance != null && Number.isFinite(Number(sb.distance)) ? Number(sb.distance) : Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return Number(a.price || 0) - Number(b.price || 0);
    };

    const groups = new Map();
    for (const p of filtered) {
      const normName = String(p.name || "").trim().toLowerCase().replace(/\s+/g, " ");
      const normUnit = String(p.unit || "").trim().toLowerCase().replace(/\s+/g, " ");
      const key = `${normName}::${normUnit}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }

    const winners = [];
    for (const group of groups.values()) {
      group.sort(rankProduct);
      const best = group[0];
      const bestStore = storeMap[best.storeId];
      const otherShopCount = new Set(group.slice(1).map((x) => x.storeId)).size;
      const reason = favs.includes(best.storeId)
        ? "favoured"
        : isSubscribed(bestStore)
          ? "featured"
          : otherShopCount > 0 && bestStore?.distance != null
            ? "nearest"
            : null;
      winners.push({
        product: best,
        reason,
        otherShopCount,
        cat: classifyProduct(best, bestStore),
      });
    }

    winners.sort((a, b) => rankProduct(a.product, b.product));
    return winners;
  }, [products.data, q, storeMap, favs]);

  const categorySections = useMemo(() => {
    const byId = new Map();
    for (const item of visibleProducts) {
      if (!byId.has(item.cat.id)) byId.set(item.cat.id, { def: item.cat, items: [] });
      byId.get(item.cat.id).items.push(item);
    }
    const order = [...CATEGORIES.map((c) => c.id), DEFAULT_CATEGORY.id];
    const all = order.filter((id) => byId.has(id)).map((id) => byId.get(id));
    return paramCat === "all" ? all : all.filter((sec) => sec.def.id === paramCat);
  }, [visibleProducts, paramCat]);

  const activeCategory = paramCat !== "all" ? getCategoryById(paramCat) : null;
  const isDefaultView = !activeCategory && !qRaw;

  const nearbyStores = (
    <>
      {/* Stores Near You */}
      <section ref={listSectionRef} data-aria-target="store-list" className="mt-6 scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-[#22252A]">Stores near you</h2>
            {stores.data?.length > 0 && (
              <span className="rounded bg-[#DDE3E1] px-2 py-0.5 text-xs font-semibold text-[#22252A] tabular-nums">
                {shownStores.length}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex max-w-full flex-wrap items-center gap-1">
              {STORE_FILTERS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`quick-${k}`}
                  onClick={() => setFilter(k)}
                  aria-pressed={paramFilter === k}
                  className={`min-h-11 shrink-0 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    paramFilter === k
                      ? "border-[#22252A] bg-[#22252A] text-[#F7F8F7]"
                      : "border-[#CFD6D4] bg-[#E8ECEB] text-[#353B3E] hover:border-[#E59500] hover:bg-[#FDF3DC]"
                  }`}
                >
                  {k === "favs" && <Heart className="mr-1 inline h-3 w-3" />}
                  {l}
                </button>
              ))}
            </div>

            {stores.data?.length > 0 && (
              <div className="inline-flex shrink-0 rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] p-0.5">
                <button
                  type="button"
                  data-testid="view-list"
                  onClick={() => setView("list")}
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                    view === "list" ? "bg-[#E59500] text-[#22252A]" : "text-[#4E5659] hover:text-[#22252A]"
                  }`}
                >
                  <List className="h-3.5 w-3.5" /> List
                </button>
                <button
                  type="button"
                  data-testid="view-map"
                  onClick={() => setView("map")}
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                    view === "map" ? "bg-[#E59500] text-[#22252A]" : "text-[#4E5659] hover:text-[#22252A]"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" /> Map
                </button>
              </div>
            )}
          </div>
        </div>

        {stores.loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[260px] w-full rounded-xl bg-[#DDE3E1]" />
            ))}
          </div>
        ) : stores.error || !stores.data?.length ? (
          <div data-testid="stores-offline" className="flex flex-col items-center rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-6 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-lg bg-[#DDE3E1] text-[#22252A]">
              {stores.error ? <Wifi className="h-5 w-5" /> : <StoreIcon className="h-5 w-5" />}
            </span>
            <p className="mt-3 font-display text-base font-semibold text-[#22252A]">
              {stores.error ? "Can't reach BlipOut right now" : "No stores near this location yet"}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#4E5659]">
              {stores.error ? "Check your connection and try again." : "Try another area — new shops and street carts join every week."}
            </p>
            {stores.error ? (
              <Btn data-testid="stores-retry-btn" onClick={stores.reload} className="mt-4">
                <RefreshCw className="h-4 w-4" /> Retry
              </Btn>
            ) : (
              <Btn data-testid="change-location-btn" onClick={() => setLocationOpen(true)} className="mt-4">
                <MapPin className="h-4 w-4" /> Change location
              </Btn>
            )}
          </div>
        ) : !shownStores.length ? (
          <EmptyState
            testid="stores-filter-empty"
            title={paramFilter === "favs" ? "No saved stores yet" : paramFilter === "open" ? "No stores open right now" : "No stores match your filter"}
            text={paramFilter === "favs" ? "Tap the heart on any shop or street cart to save it here." : undefined}
            action={<Btn variant="secondary" data-testid="clear-filters-btn" onClick={() => setFilter("all")} className="mt-4">Show all stores</Btn>}
          />
        ) : view === "map" ? (
          <div className="min-h-[420px] overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-2">
            <StoreMap center={center} stores={shownStores} onBrowse={(id) => nav(`/s/${id}`)} />
          </div>
        ) : (
          <div data-testid="store-list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shownStores.map((s) => (
              <StoreCard key={s.id} s={s} fullWidth={shownStores.length === 1} />
            ))}
          </div>
        )}
      </section>

      <ThelaItems thelas={shownStores.filter((s) => s.vendorType === "thela")} q={q} onReserved={stores.reload} />
    </>
  );

  const showStores = params.get("stores") === "1" || Boolean(params.get("filter"));

  return (
    <div className="mx-auto max-w-7xl px-3 pb-24 pt-4 sm:px-6 lg:px-8">
      {/* Greeting & Categories row */}
      {isDefaultView && (
        <section aria-label="Shop by department" className="border-b border-[#CFD6D4] pb-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-xl sm:text-3xl">{greeting.text}{firstName ? `, ${firstName}` : ""}</h1>
            <Link to="/categories" data-testid="open-categories-link" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#7A4E00] hover:underline">
              All categories <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <nav aria-label="Shopping categories" className="mt-3 flex gap-3 overflow-x-auto pb-2 sm:gap-5">
            {CATEGORIES.map((category) => (
              <Link key={category.id} to={`/shop?cat=${category.id}`} className="group flex w-20 shrink-0 flex-col items-center gap-2 text-center text-xs font-medium leading-tight sm:w-24">
                <img src={category.image} alt="" width="64" height="64" className="h-14 w-14 rounded-full object-cover sm:h-16 sm:w-16" />
                <span className="group-hover:underline">{category.label}</span>
              </Link>
            ))}
          </nav>
        </section>
      )}

      {/* BlipOut video promo banner right below greeting & categories */}
      {isDefaultView && !showStores && (
        <div className="mt-5">
          <BlipOutPromoBanner embedded />
        </div>
      )}

      {/* Active filter banner */}
      {activeCategory && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-4 py-2.5">
          <p className="text-sm font-medium text-[#22252A]">
            Showing: <span className="font-semibold">{activeCategory.title}</span>
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F0CE86] bg-[#F7F8F7] px-2.5 text-xs font-semibold text-[#22252A] hover:bg-[#E8ECEB]"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
      )}

      {!hasLoc ? (
        <div
          data-testid="location-required"
          className="mt-6 flex flex-col items-center gap-5 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-6 text-center shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-8 sm:text-left"
        >
          <img
            src="/images/store-fallback.jpg"
            alt="Local store"
            className="h-24 w-36 shrink-0 rounded-lg object-cover ring-1 ring-[#CFD6D4]"
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold text-[#22252A]">Set your delivery location</h2>
            <p className="mt-1 max-w-md text-sm text-[#4E5659]">
              Choose your locality to see real open shops, live street carts, and local deals within 10 km.
            </p>
            <div className="mt-4">
              <Btn data-testid="set-location-cta" onClick={() => setLocationOpen(true)} className="w-full sm:w-auto">
                <MapPin className="h-4 w-4" /> Set location
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Stores stay hidden until the shopper explicitly clicks to open them */}
          {!activeCategory && (showStores ? (
            <div>
              <div className="mt-5 mb-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const p = new URLSearchParams(params);
                    p.delete("stores");
                    p.delete("filter");
                    setParams(p, { replace: true });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-xs font-semibold text-[#22252A] hover:bg-[#E8ECEB]"
                >
                  <X className="h-3.5 w-3.5" /> Hide stores
                </button>
              </div>
              {nearbyStores}
            </div>
          ) : (
            <button
              type="button"
              data-testid="show-stores-btn"
              onClick={() => {
                const p = new URLSearchParams(params);
                p.set("stores", "1");
                setParams(p, { replace: true });
              }}
              className="mt-4 flex h-12 w-full items-center justify-between gap-3 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-4 text-left shadow-card transition-colors hover:border-[#E59500] hover:bg-[#FDF3DC]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <StoreIcon className="h-4 w-4 shrink-0 text-[#7A4E00]" />
                <span className="truncate font-display text-sm font-semibold text-[#22252A]">Shops &amp; live street carts near you</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#7A4E00]">
                View shops <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          ))}

          {/* Category results appear only after a shopper chooses a category or searches. */}
          {(activeCategory || qRaw) && stores.data?.length > 0 && (
            <div className="mt-6 space-y-6" data-testid="product-grid">
              {qRaw && (
                <div className="rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-4 py-3 text-sm font-medium text-[#22252A]">
                  Showing <span className="font-semibold">{categorySections.reduce((total, section) => total + section.items.length, 0)}</span> results for &ldquo;{qRaw}&rdquo;
                </div>
              )}

              {products.loading ? (
                <div className="rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card">
                  <Skeleton className="mb-4 h-7 w-48 rounded-lg bg-[#DDE3E1]" />
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <Skeleton key={i} className="aspect-[3/4] rounded-xl bg-[#DDE3E1]" />
                    ))}
                  </div>
                </div>
              ) : products.error ? (
                <ErrorState testid="products-error" message={products.error} onRetry={products.retry} />
              ) : !categorySections.length ? (
                <EmptyState
                  testid="products-empty"
                  title="No products found here yet"
                  text={qRaw ? "Try searching with a different keyword." : "Explore more categories in the Menu."}
                  action={
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {paramCat !== "all" && (
                        <Btn variant="secondary" onClick={clearFilters}>Show all items</Btn>
                      )}
                      <Link to="/categories" className="inline-flex h-11 items-center rounded-lg bg-[#E59500] px-5 text-sm font-semibold text-[#22252A] hover:bg-[#C98200]">
                        Explore categories
                      </Link>
                    </div>
                  }
                />
              ) : (
                categorySections.map(({ def, items }) => (
                  <section key={def.id} aria-label={def.title} className="border-t border-[#CFD6D4] pt-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={def.image}
                          alt=""
                          loading="lazy"
                          className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-[#CFD6D4]"
                        />
                        <div>
                          <h2 className="font-display text-lg font-semibold leading-tight text-[#22252A] sm:text-xl">
                            {def.title}
                          </h2>
                          <p className="text-xs text-[#6D7578]">{items.length} {items.length === 1 ? "item" : "items"}</p>
                        </div>
                      </div>
                      {paramCat === "all" && categorySections.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setCat(def.id)}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-xs font-semibold text-[#22252A] hover:border-[#E59500] hover:bg-[#FDF3DC]"
                        >
                          See all <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <Link
                          to="/categories"
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-xs font-semibold text-[#22252A] hover:border-[#E59500] hover:bg-[#FDF3DC]"
                        >
                          All categories
                        </Link>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                      {items.map(({ product: p, reason, otherShopCount }) => (
                        <div key={p.id} className="relative">
                          {(reason || otherShopCount > 0) && (
                            <div className="pointer-events-none absolute right-2 top-2 z-10 flex flex-col items-end gap-1">
                              {reason === "favoured" && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#22252A]/90 px-2 py-0.5 text-[10px] font-semibold text-[#F7F8F7]">
                                  <Heart className="h-2.5 w-2.5 fill-[#E59500] text-[#E59500]" /> Saved
                                </span>
                              )}
                              {reason === "featured" && (
                                <span className="rounded bg-[#E59500] px-2 py-0.5 text-[10px] font-bold text-[#22252A]">
                                  Top Pick
                                </span>
                              )}
                              {otherShopCount > 0 && (
                                <span className="rounded bg-[#F7F8F7]/95 px-1.5 py-0.5 text-[9px] font-semibold text-[#4E5659] ring-1 ring-[#CFD6D4]">
                                  +{otherShopCount} more
                                </span>
                              )}
                            </div>
                          )}
                          <ProductCard p={p} store={storeMap[p.storeId]} className="h-full w-full" />
                        </div>
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          )}
          {activeCategory && nearbyStores}
        </>
      )}
    </div>
  );
}
