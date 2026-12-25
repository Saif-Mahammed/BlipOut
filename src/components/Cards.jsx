import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { openBlipOutDialer } from "@/lib/voiceCall";
import { Clock, Navigation, Phone, Bike, Heart, ChevronRight, Star } from "lucide-react";
import { Img, Badge, Stepper } from "@/components/Primitives";
import { inr } from "@/lib/normalize";
import { useShop } from "@/context/ShopContext";
import { SpecialsStrip } from "@/components/Specials";
import StoreReviews from "@/components/StoreReviews";

export const FavButton = ({ id, className = "" }) => {
  const { favs, toggleFav } = useShop();
  const on = favs.includes(id);
  return (
    <button
      type="button"
      data-testid={`fav-btn-${id}`}
      aria-label={on ? "Remove favourite" : "Save favourite"}
      aria-pressed={on}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); toggleFav(id); }}
      className={`grid h-8 w-8 place-items-center rounded-md bg-[#F7F8F7]/95 shadow-sm ring-1 ring-[#CFD6D4] transition-transform hover:scale-105 active:scale-95 ${className}`}
    >
      <Heart className={`h-4 w-4 transition-colors ${on ? "fill-[#B4233C] text-[#B4233C]" : "text-[#4E5659]"}`} />
    </button>
  );
};

export const FulfillmentBadge = ({ deliveryEnabled, testid }) => (
  <Badge tone={deliveryEnabled ? "amber" : "slate"} testid={testid}>
    {deliveryEnabled && <Bike className="h-3 w-3" />}
    {deliveryEnabled ? "Delivery" : "Get it myself"}
  </Badge>
);

export const VendorBadge = ({ type, testid }) =>
  type === "thela" ? (
    <span data-testid={testid} className="inline-flex items-center rounded bg-[#FDF3DC] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#7A4E00] ring-1 ring-inset ring-[#F0CE86]">
      Street Cart
    </span>
  ) : (
    <span data-testid={testid} className="inline-flex items-center rounded bg-[#DDE3E1] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#353B3E]">
      Local Shop
    </span>
  );

export const OpenBadge = ({ open, testid }) => (
  <span data-testid={testid} className={`inline-flex items-center gap-1 rounded bg-[#F7F8F7]/95 px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${open ? "text-[#22252A] ring-[#CFD6D4]" : "text-[#B4233C] ring-[#E8B8C0]"}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${open ? "bg-[#2E7D4F]" : "bg-[#B4233C]"}`} />
    {open ? "Open" : "Closed"}
  </span>
);

const initials = (n = "") => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "B";

export const StoreCover = ({ s }) => (
  <img
    src={s?.vendorType === "thela" ? "/images/categories/street-carts.jpg?v=2" : "/images/store-fallback.jpg"}
    alt={s?.name || "Storefront"}
    loading="lazy"
    className={`aspect-[16/9] h-full w-full object-cover ${s?.vendorType === "thela" ? "object-[center_20%]" : ""}`}
  />
);

export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export const StoreRow = ({ s, onSelect }) => (
  <button
    type="button"
    data-testid={`store-row-${s.id}`}
    onClick={() => onSelect?.(s)}
    className="group flex min-h-[76px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[#E8ECEB]/70 sm:px-5"
  >
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#DDE3E1] ring-1 ring-[#CFD6D4]">
      {s.logo || s.image ? (
        <Img src={s.logo || s.image} name={s.name} className="h-full w-full object-cover" />
      ) : (
        <span className="notranslate grid h-full w-full place-items-center font-display text-sm font-semibold text-[#22252A]">{initials(s.name)}</span>
      )}
    </div>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="truncate font-display text-sm font-semibold text-[#22252A] group-hover:text-[#7A4E00]">{s.name}</span>
        <VendorBadge type={s.vendorType} testid={`store-vendor-${s.id}`} />
        <OpenBadge open={s.isOpen} testid={`store-open-${s.id}`} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#4E5659]">
        {s.distance != null && <span data-testid={`store-distance-${s.id}`} className="font-semibold text-[#22252A]">{s.distance.toFixed(1)} km</span>}
        {s.eta != null && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{s.eta} min</span>}
        {s.rating != null && Number(s.rating) > 0 && <span className="font-semibold text-[#7A4E00]">★ {Number(s.rating).toFixed(1)}</span>}
      </div>
    </div>
    <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-xs font-semibold text-[#22252A] group-hover:border-[#E59500] group-hover:bg-[#E59500]">
      Visit <ChevronRight className="h-3.5 w-3.5" />
    </span>
  </button>
);

export const RatingChip = ({ s, onClick }) =>
  s.rating != null && Number(s.rating) > 0 ? (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); onClick?.(); }}
      className="inline-flex items-center gap-0.5 rounded bg-[#FDF3DC] px-1.5 py-0.5 text-[11px] font-semibold text-[#7A4E00] hover:bg-[#F9E5B5]"
    >
      <Star className="h-3 w-3 fill-[#E59500] text-[#E59500]" />
      {Number(s.rating).toFixed(1)}
      {s.reviewCount ? <span className="font-normal">({s.reviewCount})</span> : null}
    </button>
  ) : null;

export const StoreCard = ({ s, fullWidth = false }) => {
  const hasCoords = s.lat != null && s.lng != null;
  const [reviews, setReviews] = useState(false);
  return (
    <article
      data-testid={`store-card-${s.id}`}
      className={`group flex flex-col overflow-hidden rounded-lg border border-[#CFD6D4] bg-[#E8ECEB]/40 transition-all duration-200 hover:border-[#E59500] hover:bg-[#F7F8F7] hover:shadow-card-hover ${fullWidth ? "max-w-md" : "w-full"}`}
    >
      {/* Clean Amazon-style Storefront Thumbnail */}
      <Link to={`/s/${s.id}`} aria-label={`Open ${s.name}`} className="relative block aspect-[16/8] w-full overflow-hidden bg-[#DDE3E1]">
        <Img
          src={s.image}
          name={s.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          fallback={<StoreCover s={s} />}
        />
        <span className="absolute left-2 top-2"><OpenBadge open={s.isOpen} testid={`store-open-${s.id}`} /></span>
        <FavButton id={s.id} className="absolute right-2 top-2" />
        {s.isSponsored && (
          <span data-testid={`store-sponsored-${s.id}`} className="absolute bottom-2 left-2 rounded bg-[#22252A]/85 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#E59500]">
            Featured
          </span>
        )}
      </Link>

      {/* Sleek Compact Metadata + Single Primary Action */}
      <div className="flex flex-1 flex-col bg-[#F7F8F7] p-3.5">
        <div className="flex items-center gap-2.5">
          {s.logo ? (
            <img src={s.logo} alt="" className="h-10 w-10 shrink-0 rounded-md border border-[#CFD6D4] bg-[#E8ECEB] object-cover" />
          ) : (
            <span className="notranslate grid h-10 w-10 shrink-0 place-items-center rounded-md border border-[#CFD6D4] bg-[#DDE3E1] font-display text-xs font-bold text-[#22252A]">
              {initials(s.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <Link to={`/s/${s.id}`} className="block truncate font-display text-sm font-semibold text-[#22252A] hover:text-[#7A4E00]">
              {s.name}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#4E5659]">
              <RatingChip s={s} onClick={() => setReviews(true)} />
              {s.distance != null && <span data-testid={`store-distance-${s.id}`} className="font-medium text-[#22252A]">{s.distance.toFixed(1)} km</span>}
              {s.eta != null && <span>· {s.eta} min</span>}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <VendorBadge type={s.vendorType} testid={`store-vendor-${s.id}`} />
          <FulfillmentBadge deliveryEnabled={s.deliveryEnabled} testid={`store-fulfillment-${s.id}`} />
        </div>

        <SpecialsStrip s={s} testid={`store-specials-${s.id}`} />

        {s.vendorType === "thela" && s.callFormatted && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); openBlipOutDialer({ number: s.callNumber }); }}
            data-testid={`store-call-number-${s.id}`}
            className="mt-2 inline-flex w-fit items-center gap-1.5 rounded border border-[#CFD6D4] bg-[#E8ECEB] px-2 py-1 font-mono text-[10.5px] font-semibold text-[#22252A] hover:border-[#E59500] hover:bg-[#FDF3DC]"
          >
            <Phone className="h-3 w-3" /> {s.callFormatted}
          </button>
        )}

        <div className="mt-auto flex items-center gap-2 pt-3">
          <Link
            to={`/s/${s.id}`}
            data-testid={`store-browse-${s.id}`}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-md bg-[#E59500] px-3 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200]"
          >
            {s.vendorType === "thela" ? "View live cart" : "Shop store"}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
          {hasCoords && (
            <a
              data-testid={`store-directions-${s.id}`}
              href={directionsUrl(s.lat, s.lng)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Directions to ${s.name}`}
              title="Get directions"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-[#BCC5C2] bg-[#E8ECEB] text-[#22252A] transition-colors hover:bg-[#DDE3E1]"
            >
              <Navigation className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
      {reviews && <StoreReviews store={s} open={reviews} onOpenChange={setReviews} />}
    </article>
  );
};

export const CompactStoreCard = StoreCard;

export const ProductCard = ({ p, store, className = "" }) => {
  const { cart, setQty } = useShop();
  const qty = cart[p.id]?.qty || 0;
  const stockQty = Math.max(0, Math.floor(Number(p.stockQty) || 0));
  const href = `/s/${p.storeId || store?.id}/p/${p.id}`;
  const discountPct = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
  useEffect(() => {
    if (qty > stockQty) setQty(p, stockQty, store);
  }, [p, qty, setQty, stockQty, store]);
  return (
    <div
      data-testid={`product-card-${p.id}`}
      className={`group flex flex-col overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card transition-all duration-150 hover:border-[#E59500] hover:shadow-card-hover ${className}`}
    >
      <Link to={href} data-testid={`product-link-${p.id}`} aria-label={p.name} className="relative block bg-[#DDE3E1] p-2.5">
        <Img src={p.image} name={p.name} className="aspect-square w-full rounded-lg object-cover transition-transform duration-200 group-hover:scale-[1.03]" />
        {discountPct > 0 && (
          <span className="absolute left-2 top-2 rounded bg-[#E59500] px-1.5 py-0.5 text-[10px] font-bold text-[#22252A] shadow-sm">
            {discountPct}% OFF
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3 pt-2.5">
        {store?.name && <p className="truncate text-[11px] font-medium text-[#6D7578]">{store.name}</p>}
        <Link to={href} className="mt-0.5 line-clamp-2 min-h-[2.3rem] break-words text-[13px] font-semibold leading-snug text-[#22252A] hover:text-[#7A4E00]">
          {p.name}
        </Link>
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate text-[#6D7578]">{p.unit || "1 unit"}</span>
          <span data-testid={`product-stock-${p.id}`} className={`shrink-0 font-semibold ${stockQty > 0 ? "text-[#2E7D4F]" : "text-[#B4233C]"}`}>
            {stockQty > 0 ? `${stockQty} left` : "Out"}
          </span>
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0">
            <p data-testid={`product-price-${p.id}`} className="font-display text-base font-bold tabular-nums leading-none text-[#22252A]">
              {inr(p.price)}
            </p>
            {p.mrp > p.price && (
              <p className="mt-0.5 truncate text-[11px] tabular-nums text-[#6D7578] line-through">{inr(p.mrp)}</p>
            )}
          </div>
          {qty === 0 && stockQty > 0 ? (
            <button
              type="button"
              data-testid={`product-${p.id}-add`}
              disabled={!p.inStock}
              onClick={() => setQty(p, 1, store)}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#E59500] px-3.5 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200] active:scale-95 disabled:opacity-40"
            >
              Add
            </button>
          ) : (
            <Stepper qty={Math.min(qty, stockQty)} maxQty={stockQty} disabled={!p.inStock || stockQty < 1} onChange={(q) => setQty(p, q, store)} testid={`product-${p.id}`} />
          )}
        </div>
      </div>
    </div>
  );
};
