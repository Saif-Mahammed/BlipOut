import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Store as StoreIcon, ShieldCheck, Trash2, MapPin, Truck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useShop } from "@/context/ShopContext";
import { api, asList } from "@/lib/api";
import { toProduct, inr } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import useNearbyStores, { cachedStore } from "@/lib/useNearbyStores";
import { Img, Stepper, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { ProductCard, OpenBadge } from "@/components/Cards";
import BackButton from "@/components/BackButton";

export default function ProductPage() {
  const { storeId, productId } = useParams();
  const stores = useNearbyStores();
  const store = (stores.data || []).find((x) => String(x.id) === String(storeId)) || cachedStore(storeId);
  const products = useLoad(() => api.products({ storeId }).then((d) => asList(d, "products").map(toProduct)), [storeId], true);
  const { cart, setQty, setCartOpen } = useShop();
  const p = (products.data || []).find((x) => String(x.id) === String(productId));

  if (products.loading) {
    return (
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 md:grid-cols-[1fr_1fr_320px]">
        <Skeleton className="aspect-square rounded-xl bg-[#DDE3E1]" />
        <Skeleton className="h-72 rounded-xl bg-[#DDE3E1]" />
        <Skeleton className="h-72 rounded-xl bg-[#DDE3E1]" />
      </div>
    );
  }
  if (products.error) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <BackButton />
        <div className="mt-4"><ErrorState testid="product-error" message={products.error} onRetry={products.reload} /></div>
      </div>
    );
  }
  if (!p) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-28 pt-6">
        <BackButton />
        <div className="mt-4">
          <EmptyState
            testid="product-not-found"
            title="Product not available"
            text="It may have been removed by the store."
            action={<Link to={`/s/${storeId}`} className="mt-4 inline-block text-sm font-semibold text-[#7A4E00] underline-offset-4 hover:underline">Back to store</Link>}
          />
        </div>
      </div>
    );
  }

  const stock = Math.max(0, Math.floor(Number(p.stockQty) || 0));
  const qty = Math.min(cart[p.id]?.qty || 0, stock);
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  const more = (products.data || []).filter((x) => x.id !== p.id && x.inStock !== false && Number(x.stockQty) > 0).slice(0, 10);

  return (
    <div data-testid="product-page" className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-20">
      <BackButton fallback={`/s/${storeId}`} />

      <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_300px]">
        {/* Product Photo Frame */}
        <div className="overflow-hidden rounded-xl border border-[#CFD6D4] bg-white p-4 shadow-card">
          <Img contain src={p.image} name={p.name} className="aspect-square w-full rounded-lg bg-white" />
        </div>

        {/* Product Info */}
        <div className="min-w-0 py-2 lg:px-2">
          {p.category && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7A4E00]">{p.category}</p>}
          <h1 data-testid="product-page-name" className="mt-1.5 break-words font-display text-2xl font-semibold leading-snug text-[#22252A]">
            {p.name}
          </h1>
          {store && (
            <Link to={`/s/${store.id}`} className="mt-1 inline-block text-xs font-semibold text-[#7A4E00] hover:underline">
              Visit {store.name}
            </Link>
          )}
          <div className="my-4 border-t border-[#CFD6D4]" />

          <div className="flex flex-wrap items-baseline gap-2.5">
            {off > 0 && <span className="rounded bg-[#E59500] px-2 py-0.5 text-xs font-bold text-[#22252A]">-{off}%</span>}
            <span data-testid="product-page-price" className="font-display text-3xl font-bold tabular-nums text-[#22252A]">
              {inr(p.price)}
            </span>
          </div>
          {off > 0 && (
            <p className="mt-1 text-xs text-[#6D7578]">
              M.R.P.: <span className="tabular-nums line-through">{inr(p.mrp)}</span>
            </p>
          )}
          {p.unit && <p className="mt-1.5 text-sm font-medium text-[#4E5659]">Pack size: {p.unit}</p>}

          {p.description && (
            <div className="mt-4 border-t border-[#CFD6D4] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6D7578]">About this item</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-[#353B3E]">{p.description}</p>
            </div>
          )}
        </div>

        {/* Amazon-style Buy Box */}
        <aside className="rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card lg:sticky lg:top-28 lg:self-start">
          <p className="font-display text-2xl font-bold tabular-nums text-[#22252A]">{inr(p.price)}</p>
          <p data-testid="product-page-stock" className={`mt-1.5 text-sm font-semibold ${stock > 0 ? "text-[#2E7D4F]" : "text-[#B4233C]"}`}>
            {stock > 0 ? `In stock (${stock} left)` : "Currently out of stock"}
          </p>

          {store && (
            <div className="mt-3 space-y-1.5 border-y border-[#CFD6D4] py-3 text-xs text-[#4E5659]">
              <p className="flex items-center gap-2"><StoreIcon className="h-3.5 w-3.5 shrink-0 text-[#6D7578]" /> Sold by <Link to={`/s/${store.id}`} className="font-semibold text-[#22252A] hover:underline">{store.name}</Link></p>
              {store.distance != null && <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 shrink-0 text-[#6D7578]" /> {store.distance.toFixed(1)} km away</p>}
              <p className="flex items-center gap-2"><Truck className="h-3.5 w-3.5 shrink-0 text-[#6D7578]" /> {store.deliveryEnabled ? "Delivery or get it myself" : "Get it myself"}</p>
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {qty > 0 && (
              <div className="flex items-center justify-between gap-2">
                <Stepper qty={qty} maxQty={stock} onChange={(q) => setQty(p, q, store)} testid="product-page" />
                <button
                  type="button"
                  data-testid="product-page-remove"
                  aria-label={`Remove ${p.name} from cart`}
                  onClick={() => { setQty(p, 0, store); toast.success(`Removed ${p.name} from cart`); }}
                  className="grid h-9 w-9 place-items-center rounded-lg border border-[#E8B8C0] bg-[#FBECEF] text-[#B4233C] hover:bg-[#F5D5DC]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
            <Btn
              data-testid="product-page-add"
              disabled={!p.inStock || stock < 1}
              onClick={() => (qty > 0 ? setCartOpen(true) : setQty(p, 1, store))}
              className="w-full"
            >
              {stock < 1 ? "Out of stock" : qty > 0 ? "Go to Cart" : "Add to Cart"}
            </Btn>
            <Btn
              variant="teal"
              disabled={!p.inStock || stock < 1}
              onClick={() => { if (qty === 0) setQty(p, 1, store); setCartOpen(true); }}
              className="w-full"
            >
              Buy Now
            </Btn>
          </div>

          {store && (
            <div className="mt-4 flex items-center justify-between border-t border-[#CFD6D4] pt-3">
              <span className="text-xs text-[#6D7578]">Store status</span>
              <OpenBadge open={store.isOpen} />
            </div>
          )}

          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-[#6D7578]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2E7D4F]" />
            Protected payments — unaccepted orders are cancelled and refunded automatically.
          </p>
        </aside>
      </div>

      {more.length > 0 && (
        <section className="mt-8 border-t border-[#CFD6D4] pt-5">
          <h2 className="mb-4 font-display text-lg font-semibold text-[#22252A]">More from this store</h2>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {more.map((x) => <ProductCard key={x.id} p={x} store={store} />)}
          </div>
        </section>
      )}
    </div>
  );
}
