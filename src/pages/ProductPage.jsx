import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Store as StoreIcon, ShieldCheck, Trash2 } from "lucide-react";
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

  if (products.loading) return <div className="mx-auto grid max-w-5xl gap-6 px-4 pt-6 md:grid-cols-2"><Skeleton className="aspect-square rounded-3xl bg-slate-200/70" /><Skeleton className="h-64 rounded-3xl bg-slate-200/70" /></div>;
  if (products.error) return <div className="mx-auto max-w-2xl px-4 pt-6"><BackButton /><div className="mt-4"><ErrorState testid="product-error" message={products.error} onRetry={products.reload} /></div></div>;
  if (!p) return <div className="mx-auto max-w-2xl px-4 pb-28 pt-6"><BackButton /><div className="mt-4"><EmptyState testid="product-not-found" title="Product not available" text="It may have been removed by the store." action={<Link to={`/s/${storeId}`} className="mt-4 inline-block text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">Back to store</Link>} /></div></div>;

  const stock = Math.max(0, Math.floor(Number(p.stockQty) || 0));
  const qty = Math.min(cart[p.id]?.qty || 0, stock);
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  const more = (products.data || []).filter((x) => x.id !== p.id).slice(0, 10);

  return (
    <div data-testid="product-page" className="mx-auto max-w-5xl px-4 pb-36 pt-3 sm:px-6 lg:pb-24">
      <BackButton fallback={`/s/${storeId}`} />
      <div className="mt-2 grid gap-6 md:grid-cols-2 md:gap-10">
        <Img src={p.image} name={p.name} className="aspect-square w-full rounded-3xl border border-slate-200 bg-white" />
        <div className="min-w-0">
          {p.category && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">{p.category}</p>}
          <h1 data-testid="product-page-name" className="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{p.name}</h1>
          {p.unit && <p className="mt-1 text-sm text-slate-500">{p.unit}</p>}
          <div className="mt-4 flex items-baseline gap-3">
            <span data-testid="product-page-price" className="text-3xl font-semibold tabular-nums text-slate-900">{inr(p.price)}</span>
            {off > 0 && <><span className="text-base tabular-nums text-slate-400 line-through">{inr(p.mrp)}</span><span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">{off}% off</span></>}
          </div>
          <p data-testid="product-page-stock" className={`mt-2 text-sm font-medium ${stock > 0 ? "text-emerald-700" : "text-rose-700"}`}>{stock > 0 ? `${stock} in stock` : "Out of stock"}</p>
          {p.description && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-600">{p.description}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {qty > 0 ? (
              <>
                <Stepper qty={qty} maxQty={stock} onChange={(q) => setQty(p, q, store)} testid="product-page" />
                <button
                  type="button"
                  data-testid="product-page-remove"
                  aria-label={`Remove ${p.name} from cart`}
                  title={`Remove ${p.name}`}
                  onClick={() => { setQty(p, 0, store); toast.success(`Removed ${p.name} from cart`); }}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-700"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </>
            ) : null}
            <Btn data-testid="product-page-add" disabled={!p.inStock || stock < 1} onClick={() => (qty > 0 ? setCartOpen(true) : setQty(p, 1, store))} className="h-12 flex-1 sm:flex-none sm:px-8">{stock < 1 ? "Out of stock" : qty > 0 ? "View cart" : "Add to cart"}</Btn>
          </div>
          {store && (
            <Link to={`/s/${store.id}`} data-testid="product-page-store" className="mt-6 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition-colors hover:border-slate-300">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white"><StoreIcon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{store.name}</span><span className="text-xs text-slate-500">{store.distance != null ? `${store.distance.toFixed(1)} km away · ` : ""}Visit store</span></span>
              <OpenBadge open={store.isOpen} />
            </Link>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Paid orders are protected — unaccepted orders are cancelled and refunded automatically.</p>
        </div>
      </div>
      {more.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-base font-semibold tracking-tight text-slate-900 md:text-lg">More from this store</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{more.map((x) => <ProductCard key={x.id} p={x} store={store} />)}</div>
        </section>
      )}
    </div>
  );
}
