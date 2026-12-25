import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Plus, ScanLine, Sparkles, Trash2, X } from "lucide-react";
import ScanProduct from "@/components/store/ScanProduct";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { openRazorpay } from "@/lib/razorpay";
import { prepareProductImage } from "@/lib/product-image";
import { toProduct } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Img, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { Panel, ListSkeleton } from "@/components/Dash";

const inputCls = "h-10 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm text-[#22252A] outline-none focus:border-slate-400 focus:bg-[#F7F8F7]";

const Row = ({ p, onPatch, onDelete, deleting }) => {
  const [price, setPrice] = useState(String(p.price ?? ""));
  const [mrp, setMrp] = useState(p.mrp == null ? "" : String(p.mrp));
  const dirty = price !== String(p.price ?? "") || mrp !== (p.mrp == null ? "" : String(p.mrp));
  const save = () => onPatch(p, { price: Number(price), mrp: mrp === "" ? null : Number(mrp) });
  return (
    <li data-testid={`catalog-row-${p.id}`} className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#E8ECEB]/70 sm:p-5">
      <div className="flex items-center gap-3.5">
        <Img contain src={p.image} name={p.name} className="h-14 w-14 shrink-0 rounded-xl border border-[#CFD6D4] bg-white" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-[#22252A] sm:text-base">{p.name}</p>
          <p className="mt-0.5 truncate text-xs text-[#6D7578]">{[p.unit, p.category].filter(Boolean).join(" · ") || "Product"} · <span className={`font-semibold ${p.inStock ? "text-[#2E7D4F]" : "text-rose-600"}`}>{p.inStock ? `${p.stockQty || 1} in stock` : "Out of stock"}</span></p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onPatch(p, { stockQty: (Number(p.stockQty) || 0) + 10 })}
            className="hidden h-9 items-center rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 sm:inline-flex"
          >
            +10 stock
          </button>
          <Switch data-testid={`stock-toggle-${p.id}`} aria-label={`${p.inStock ? "Mark" : "Put"} ${p.name} ${p.inStock ? "out of stock" : "in stock"}`} checked={p.inStock} onCheckedChange={(v) => onPatch(p, { stockQty: v ? Math.max(1, p.stockQty) : 0 })} className="data-[state=checked]:bg-[#2E7D4F]" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-end sm:gap-3">
        <label className="min-w-0 sm:w-32"><span className="mb-1 block text-[11px] font-medium text-[#6D7578]">Price (₹)</span><input aria-label={`${p.name} price in rupees`} data-testid={`price-input-${p.id}`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} onKeyDown={(e) => e.key === "Enter" && dirty && save()} placeholder="Price" className={inputCls} /></label>
        <label className="min-w-0 sm:w-32"><span className="mb-1 block text-[11px] font-medium text-[#6D7578]">MRP (₹)</span><input aria-label={`${p.name} MRP in rupees`} data-testid={`mrp-input-${p.id}`} inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} onKeyDown={(e) => e.key === "Enter" && dirty && save()} placeholder="Optional" className={inputCls} /></label>
        <div className="col-span-2 flex items-center gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={() => onPatch(p, { stockQty: (Number(p.stockQty) || 0) + 10 })}
            className="inline-flex h-10 items-center rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-xs font-semibold text-emerald-800 sm:hidden"
          >
            +10 stock
          </button>
          <Btn data-testid={`price-save-${p.id}`} disabled={!dirty || !Number.isFinite(Number(price)) || Number(price) <= 0} onClick={save} className={`h-10 flex-1 sm:flex-none ${dirty ? "" : "opacity-45"}`}>Save</Btn>
          <button type="button" data-testid={`delete-product-${p.id}`} aria-label={`Delete ${p.name}`} title={`Delete ${p.name}`} disabled={deleting} onClick={() => onDelete(p)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-600 hover:text-[#F7F8F7] disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
    </li>
  );
};

const EMPTY = { name: "", price: "", mrp: "", unit: "", category: "", image_url: "", in_stock: true };

const AddProduct = ({ storeId, open, onOpenChange, onCreated }) => {
  const photoInput = useRef(null);
  const previewUrl = useRef(null);
  const [f, setF] = useState(EMPTY);
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const clearPhoto = () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setImageFile(null);
  };
  const reset = () => { clearPhoto(); setF(EMPTY); };
  const choosePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const prepared = await prepareProductImage(file);
      clearPhoto();
      setImageFile(prepared);
      previewUrl.current = URL.createObjectURL(prepared);
    } catch (error) {
      toast.error(error.message);
    }
  };
  const submit = async () => {
    if (!imageFile && !f.image_url.trim()) {
      toast("Add a product photo so customers can see the item.");
      photoInput.current?.click();
      return;
    }
    setBusy(true);
    let createdProductId = null;
    try {
      const description = f.category.trim() ? `Category: ${f.category.trim()}` : undefined;
      const created = await api.createProduct({ ...f, description, store_id: storeId, price: Number(f.price), mrp: f.mrp ? Number(f.mrp) : null, isActive: false });
      createdProductId = created?.id || created?.product?.id;
      if (!createdProductId) throw new Error("The product draft was created without an ID. Refresh your catalog before retrying.");
      if (imageFile) await api.uploadProductImage(createdProductId, imageFile);
      await api.updateProduct(createdProductId, { isActive: true, stockQty: f.in_stock ? 1 : 0 });
      toast.success("Product added to your catalog"); reset(); onOpenChange(false); onCreated();
    } catch (e) {
      if (createdProductId) {
        onCreated();
        toast.error(`Product saved as a draft; it could not be published yet. ${e.response ? errorMessage(e) : e.message}`);
      } else toast.error(e.response ? errorMessage(e) : e.message);
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(value) => { onOpenChange(value); if (!value) reset(); }}>
      <DialogContent data-testid="add-product-modal" className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">Add product</DialogTitle>
          <DialogDescription>Add a clear product photo and confirm the details before publishing it to your store.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input aria-label="Product name" data-testid="new-product-name" value={f.name} onChange={set("name")} placeholder="Product name" className={`${inputCls} sm:col-span-2`} />
          <input aria-label="Price in rupees" data-testid="new-product-price" inputMode="decimal" value={f.price} onChange={set("price")} placeholder="Price ₹" className={inputCls} />
          <input aria-label="Maximum retail price in rupees, optional" data-testid="new-product-mrp" inputMode="decimal" value={f.mrp} onChange={set("mrp")} placeholder="MRP ₹ (optional)" className={inputCls} />
          <input aria-label="Product unit, optional" data-testid="new-product-unit" value={f.unit} onChange={set("unit")} placeholder="Unit, e.g. 500 g" className={inputCls} />
          <input aria-label="Product category, optional" data-testid="new-product-category" value={f.category} onChange={set("category")} placeholder="Category" className={inputCls} />
          <input aria-label="Product image URL, optional" data-testid="new-product-image" value={f.image_url} onChange={set("image_url")} placeholder="Image URL (optional)" className="h-10 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm text-[#22252A] outline-none focus:border-slate-400 focus:bg-[#F7F8F7] sm:col-span-2" />
          <input ref={photoInput} data-testid="new-product-photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" className="hidden" onChange={choosePhoto} />
          <div className="flex items-center gap-3 sm:col-span-2">
            {previewUrl.current && <img src={previewUrl.current} alt="New product preview" className="h-14 w-14 rounded-xl object-cover" />}
            <Btn type="button" variant="secondary" onClick={() => photoInput.current?.click()} className="h-10 flex-1"><ImagePlus className="h-4 w-4" />{imageFile ? "Change product photo" : "Take or choose a product photo"}</Btn>
            {imageFile && <button type="button" aria-label="Remove selected photo" onClick={clearPhoto} className="grid h-10 w-10 place-items-center rounded-xl border border-[#CFD6D4] text-[#4E5659]"><X className="h-4 w-4" /></button>}
          </div>
          <label className="flex items-center justify-between rounded-xl border border-[#CFD6D4] px-3 py-2 text-sm text-[#353B3E] sm:col-span-2">
            In stock <Switch data-testid="new-product-stock" checked={f.in_stock} onCheckedChange={(v) => setF((s) => ({ ...s, in_stock: v }))} className="data-[state=checked]:bg-[#22252A]" />
          </label>
        </div>
        <Btn data-testid="new-product-submit" disabled={busy || !f.name.trim() || !Number.isFinite(Number(f.price)) || Number(f.price) <= 0} onClick={submit} className="h-11 w-full">{busy ? "Adding…" : "Add product"}</Btn>
      </DialogContent>
    </Dialog>
  );
};

export default function CatalogManager({ storeId }) {
  const { user } = useAuth();
  const products = useLoad(() => api.storeProducts(storeId).then((d) => asList(d, "products").map(toProduct)), [storeId], !!storeId);
  const tierStatus = useLoad(() => api.storeProductTier(storeId), [storeId], !!storeId);
  const [open, setOpen] = useState(false);
  const [scan, setScan] = useState(false);
  const [tierOpen, setTierOpen] = useState(false);
  const [upgradingKey, setUpgradingKey] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const upgradeTier = async (tier) => {
    if (!tier || tier.pricePaise <= 0 || upgradingKey) return;
    setUpgradingKey(tier.key);
    try {
      const order = await api.createProductTierOrder({ storeId, tierKey: tier.key });
      const payment = await openRazorpay(
        { id: order.orderId, amount: order.amountPaise, currency: order.currency, keyId: order.keyId },
        { user, description: `BlipOut Catalog · ${tier.label}` },
      );
      await api.verifyProductTierOrder({
        storeId,
        tierKey: tier.key,
        razorpay_order_id: payment.razorpay_order_id,
        razorpay_payment_id: payment.razorpay_payment_id,
        razorpay_signature: payment.razorpay_signature,
      });
      toast.success(`Catalog upgraded to ${tier.label}!`);
      setTierOpen(false);
      await tierStatus.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUpgradingKey(null);
    }
  };

  const patch = async (p, body) => {
    const prev = products.data;
    products.setData((list) => list.map((x) => (x.id === p.id ? {
      ...x,
      ...(body.stockQty !== undefined && { stockQty: body.stockQty, inStock: body.stockQty > 0 }),
      ...(body.in_stock !== undefined && { inStock: body.in_stock }),
      ...(body.price !== undefined && { price: body.price, mrp: body.mrp }),
    } : x)));
    try {
      const saved = await api.updateProduct(p.id, body);
      if (saved && typeof saved === "object") {
        products.setData((list) => list.map((x) => (x.id === p.id ? toProduct({ ...x, ...saved }) : x)));
      }
      toast.success(body.stockQty !== undefined ? (body.stockQty > 0 ? "Marked in stock" : "Marked out of stock") : "Saved");
    }
    catch (e) { products.setData(prev); toast.error(errorMessage(e)); }
  };

  const remove = async (product) => {
    if (!window.confirm(`Remove “${product.name}” from your catalog? It will no longer be listed for customers.`)) return;
    setDeletingId(product.id);
    try {
      await api.deleteProduct(product.id);
      products.setData((list) => list.filter((item) => item.id !== product.id));
      toast.success("Product removed from your catalog");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeletingId(null);
    }
  };

  const tier = tierStatus.data;
  const activeTier = tier?.activeTier;

  return (
    <Panel testid="catalog-manager" title="Catalog" meta={products.data && `${products.data.length} products`}>
      {tier && activeTier && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFD6D4] bg-[#E8ECEB] px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#22252A]">
              {activeTier.label} · {tier.currentCount} / {activeTier.maxProducts} products used
            </p>
            <p className="text-[11px] text-[#4E5659]">
              {tier.remainingSlots > 0
                ? `${tier.remainingSlots} product slots remaining`
                : "Limit reached — upgrade your plan to add more products"}
            </p>
          </div>
          <Btn onClick={() => setTierOpen(true)} className="h-9 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A]">
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />Upgrade Plan
          </Btn>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-b border-slate-100 px-4 py-3">
        <Btn data-testid="add-product-btn" variant="secondary" onClick={() => setOpen(true)} disabled={!storeId} className="h-10"><Plus className="h-4 w-4" />Add manually</Btn>
        <Btn data-testid="scan-product-btn" onClick={() => setScan(true)} disabled={!storeId} className="h-10"><ScanLine className="h-4 w-4" />Scan to add</Btn>
      </div>
      {products.loading ? <ListSkeleton h="h-16" /> : products.error ? <div className="p-4"><ErrorState testid="catalog-error" message={products.error} onRetry={products.reload} /></div>
        : !products.data?.length ? <div className="p-4"><EmptyState testid="catalog-empty" title="No products yet" text="Add your first product to start selling." /></div>
        : <ul className="divide-y divide-slate-100">{products.data.map((p) => <Row key={`${p.id}-${p.price}-${p.mrp}`} p={p} onPatch={patch} onDelete={remove} deleting={deletingId === p.id} />)}</ul>}
      <ScanProduct storeId={storeId} open={scan} onOpenChange={setScan} onCreated={() => { products.reload(); tierStatus.reload(); }} />
      <AddProduct storeId={storeId} open={open} onOpenChange={setOpen} onCreated={() => { products.reload(); tierStatus.reload(); }} />
      <Dialog open={tierOpen} onOpenChange={setTierOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto bg-[#F7F8F7]">
          <DialogHeader>
            <DialogTitle className="text-[#22252A]">Store Catalog Plans</DialogTitle>
            <DialogDescription className="text-[#4E5659]">First 100 products are free. Upgrade monthly via Razorpay as your catalog grows (up to 2,000 products).</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(tier?.tiers || []).map((t) => {
              const isCurrent = activeTier?.key === t.key;
              return (
                <div key={t.key} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${isCurrent ? "border-[#4E5659] bg-[#E8ECEB]" : "border-[#CFD6D4] bg-[#F7F8F7]"}`}>
                  <div>
                    <p className="text-sm font-semibold text-[#22252A]">{t.label}</p>
                    <p className="text-xs text-[#4E5659]">{t.priceRupees === 0 ? "Free forever" : `₹${t.priceRupees} / 30 days`}</p>
                  </div>
                  {isCurrent ? (
                    <span className="rounded-full bg-[#22252A] px-3 py-1 text-xs font-semibold text-[#F7F8F7]">Current</span>
                  ) : t.priceRupees > 0 ? (
                    <Btn disabled={!!upgradingKey} onClick={() => upgradeTier(t)} className="h-9 bg-[#22252A] text-[#F7F8F7] hover:bg-[#2E333A]">
                      {upgradingKey === t.key ? "Opening…" : `Pay ₹${t.priceRupees}`}
                    </Btn>
                  ) : null}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
