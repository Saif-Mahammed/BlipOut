import { openBlipOutDialer } from "@/lib/voiceCall";
import { Clock, Navigation, Phone, Store as StoreIcon, Bike, Heart } from "lucide-react";
import { Img, Badge, Stepper, LiveDot } from "@/components/Primitives";
import { inr } from "@/lib/normalize";
import { useShop } from "@/context/ShopContext";
import { SpecialsStrip } from "@/components/Specials";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StoreReviews, { RatingChip } from "@/components/StoreReviews";

export const FavButton = ({ id, className = "" }) => {
  const { favs, toggleFav } = useShop();
  const on = favs.includes(id);
  return (
    <button type="button" data-testid={`fav-btn-${id}`} aria-label={on ? "Remove favourite" : "Save favourite"} aria-pressed={on} onClick={(e) => { e.stopPropagation(); toggleFav(id); }}
      className={`grid h-11 w-11 place-items-center rounded-full bg-white/95 shadow-card backdrop-blur transition-transform hover:scale-105 active:scale-95 ${className}`}>
      <Heart className={`h-4 w-4 transition-colors ${on ? "fill-rose-500 text-rose-500" : "text-slate-700"}`} />
    </button>
  );
};

export const FulfillmentBadge = ({ deliveryEnabled, testid }) => (
  <Badge tone={deliveryEnabled ? "slate" : "amber"} testid={testid}>
    {deliveryEnabled ? <Bike className="h-3 w-3" /> : <StoreIcon className="h-3 w-3" />}
    {deliveryEnabled ? "Store delivery · Pickup" : "Store pickup only"}
  </Badge>
);

export const VendorBadge = ({ type, testid }) =>
  type === "thela" ? (
    <span data-testid={testid} className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-indigo-300"><LiveDot color="bg-indigo-400" />Street Cart · Live Location</span>
  ) : (
    <span data-testid={testid} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"><StoreIcon className="h-3 w-3" />Shop</span>
  );

export const OpenBadge = ({ open, testid }) => (
  <span data-testid={testid} className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${open ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-rose-50 text-rose-700 ring-rose-600/20"}`}>
    {open ? <LiveDot /> : <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
    {open ? "Open Now" : "Closed"}
  </span>
);

const COVERS = [
  "from-slate-900 via-slate-700 to-indigo-700",
  "from-slate-800 via-slate-700 to-emerald-600",
  "from-indigo-950 via-slate-800 to-slate-600",
  "from-emerald-900 via-slate-800 to-slate-700",
  "from-slate-700 via-indigo-800 to-slate-900",
  "from-slate-900 via-emerald-800 to-indigo-900",
];
const hash = (s = "") => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const initials = (n = "") => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "B";

export const StoreCover = ({ s }) => {
  const h = hash(s.id || s.name);
  return (
    <div className={`relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br ${COVERS[h % COVERS.length]}`}>
      <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full border border-white/10" style={{ transform: `translateX(${-(h % 40)}px)` }} />
      <div className="absolute -bottom-20 left-6 h-44 w-44 rounded-full border border-white/10" style={{ transform: `translateX(${h % 60}px)` }} />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,.14),transparent_55%)]" />
      <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden><defs><pattern id={`g-${h}`} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="white" /></pattern></defs><rect width="100%" height="100%" fill={`url(#g-${h})`} /></svg>
    </div>
  );
};

export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export const StoreCard = ({ s, fullWidth = false }) => {
  const hasCoords = s.lat != null && s.lng != null;
  const [reviews, setReviews] = useState(false);
  return (
    <div data-testid={`store-card-${s.id}`}
      className={`group flex shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white shadow-card transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-[#D8CBB8] hover:shadow-card-hover sm:w-80 md:w-full ${fullWidth ? "w-full md:max-w-md" : "w-[min(18.5rem,82vw)]"}`}>
      <div className="relative">
        <Link to={`/s/${s.id}`} aria-label={`Open ${s.name}`}><Img src={s.image} name={s.name} className="aspect-[16/9] w-full" fallback={<StoreCover s={s} />} /></Link>
        <span className="notranslate absolute -bottom-6 left-4 grid h-12 w-12 place-items-center rounded-xl border-[3px] border-white bg-slate-900 text-sm font-bold tracking-tight text-white shadow-card">{initials(s.name)}</span>
        <span className="absolute right-3 top-3"><OpenBadge open={s.isOpen} testid={`store-open-${s.id}`} /></span>
        <FavButton id={s.id} className="absolute left-3 top-3" />
      </div>
      <div className="flex flex-1 flex-col p-4 pt-8">
        <Link to={`/s/${s.id}`} className="truncate text-[15px] font-semibold tracking-tight text-slate-900 hover:underline">{s.name}</Link>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {s.distance != null && <span data-testid={`store-distance-${s.id}`} className="font-medium text-slate-700">{s.distance.toFixed(1)} km away</span>}
          {s.eta != null && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{s.eta} min</span>}
          <RatingChip s={s} onClick={() => setReviews(true)} />
          {s.vendorType === "thela" && s.route.length > 1 && <span data-testid={`store-route-${s.id}`} className="font-medium text-indigo-700">{s.route.length} stops today</span>}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <VendorBadge type={s.vendorType} testid={`store-vendor-${s.id}`} />
          <FulfillmentBadge deliveryEnabled={s.deliveryEnabled} testid={`store-fulfillment-${s.id}`} />
          {s.isSponsored && <span data-testid={`store-sponsored-${s.id}`} className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">Sponsored</span>}
        </div>
        <SpecialsStrip s={s} testid={`store-specials-${s.id}`} />
        {s.vendorType === "thela" && s.callFormatted && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openBlipOutDialer({ number: s.callNumber });
            }}
            data-testid={`store-call-number-${s.id}`}
            className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            <Phone className="h-3 w-3" /> {s.callFormatted}
          </button>
        )}
        <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
          {hasCoords ? (
            <a data-testid={`store-directions-${s.id}`} href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#1C1915] px-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#332D26] active:scale-[0.98] transition-[background-color,transform] sm:text-sm">
              <Navigation className="h-4 w-4 shrink-0" />Get Directions
            </a>
          ) : (
            <span data-testid={`store-directions-${s.id}`} aria-disabled className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#1C1915]/40 px-2 text-xs font-semibold text-[#FAF7F2] sm:text-sm">
              <Navigation className="h-4 w-4 shrink-0" />Get Directions
            </span>
          )}
          <Link to={`/s/${s.id}`} data-testid={`store-browse-${s.id}`}
            className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5DDD0] bg-[#F3EEE6] px-2 text-xs font-semibold text-[#1C1915] transition-[background-color,transform] hover:bg-[#EFE8DC] active:scale-[0.98] sm:text-sm">
            <StoreIcon className="h-4 w-4 shrink-0" />{s.vendorType === "thela" ? "View cart" : "Visit store"}
          </Link>
        </div>
      </div>
      {reviews && <StoreReviews store={s} open={reviews} onOpenChange={setReviews} />}
    </div>
  );
};

export const ProductCard = ({ p, store }) => {
  const { cart, setQty } = useShop();
  const qty = cart[p.id]?.qty || 0;
  const stockQty = Math.max(0, Math.floor(Number(p.stockQty) || 0));
  const href = `/s/${p.storeId || store?.id}/p/${p.id}`;
  useEffect(() => {
    if (qty > stockQty) setQty(p, stockQty, store);
  }, [p, qty, setQty, stockQty, store]);
  return (
    <div data-testid={`product-card-${p.id}`} className="group flex flex-col rounded-2xl border border-[#E5DDD0] bg-white p-2.5 shadow-card transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-[#D8CBB8] hover:shadow-card-hover">
      <Link to={href} data-testid={`product-link-${p.id}`} aria-label={p.name}><Img src={p.image} name={p.name} className="aspect-square w-full rounded-xl" /></Link>
      <div className="flex flex-1 flex-col px-1 pt-3">
        <Link to={href} className="line-clamp-2 min-h-[2.5rem] break-words text-sm font-medium leading-5 text-[#1C1915] hover:underline">{p.name}</Link>
        {p.unit && <p className="mt-0.5 text-xs text-[#6B6155]">{p.unit}</p>}
        <p data-testid={`product-stock-${p.id}`} className={`mt-1 text-xs ${stockQty > 0 ? "text-[#6B6155]" : "font-medium text-rose-700"}`}>
          {stockQty > 0 ? `${stockQty} available` : "Out of stock"}
        </p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
          <div>
            <p data-testid={`product-price-${p.id}`} className="text-sm font-semibold tabular-nums text-[#1C1915]">{inr(p.price)}</p>
            {p.mrp > p.price && <p className="text-[11px] tabular-nums text-[#8F8476] line-through">{inr(p.mrp)}</p>}
          </div>
          <Stepper qty={Math.min(qty, stockQty)} maxQty={stockQty} disabled={!p.inStock || stockQty < 1} onChange={(q) => setQty(p, q, store)} testid={`product-${p.id}`} />
        </div>
      </div>
    </div>
  );
};
