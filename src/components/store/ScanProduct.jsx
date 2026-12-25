import { useRef, useState } from "react";
import { toast } from "sonner";
import { ScanLine, Camera, Loader2, Sparkles, RotateCcw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { prepareProductImage } from "@/lib/product-image";
import { Btn } from "@/components/Primitives";

const cls = "h-10 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 text-sm text-[#22252A] outline-none focus:border-slate-400 focus:bg-[#F7F8F7]";
const FIELDS = [["name", "Product name", 2], ["brand", "Brand", 1], ["category", "Category", 1], ["unit", "Unit / size", 1], ["barcode", "Barcode", 1], ["price", "Your price ₹", 1], ["mrp", "MRP ₹", 1], ["stock", "Stock qty", 1], ["description", "Description", 2]];

export default function ScanProduct({ storeId, open, onOpenChange, onCreated }) {
  const input = useRef(null);
  const photoUrl = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [f, setF] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [busy, setBusy] = useState(false);
  const reset = () => {
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    photoUrl.current = null;
    setPhoto(null); setImageFile(null); setF(null); setDraftId(null);
  };

  const scan = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    photoUrl.current = URL.createObjectURL(file);
    setPhoto(photoUrl.current);
    setImageFile(null); setF(null); setDraftId(null); setBusy(true);
    try {
      const preparedImage = await prepareProductImage(file);
      setImageFile(preparedImage);
      const d = await api.aiScanProduct(preparedImage, storeId);
      const p = d?.scan ?? {};
      setDraftId(d?.id || d?.product?.id || null);
      setF({ name: p.name ?? d.name ?? "", brand: p.brand ?? "", category: p.category ?? "", unit: p.unit ?? p.size ?? d.unit ?? "unit", barcode: p.barcode ?? d.barcode ?? "", price: String(p.price_suggestion_inr ?? p.mrp_inr ?? d.price ?? ""), mrp: String(p.mrp_inr ?? d.compare_price ?? ""), stock: "1", description: p.description ?? d.description ?? "", image_url: "", in_stock: true, confidence: p.confidence ?? null });
      toast.success("Blip AI filled in the details — check and add");
    } catch (err) { toast.error(err.response ? errorMessage(err) : err.message); reset(); }
    setBusy(false);
  };

  const add = async () => {
    setBusy(true);
    try {
      const { confidence: _confidence, in_stock: inStock, ...body } = f;
      if (!draftId) throw new Error("The scanned draft is missing. Scan the product again.");
      const price = Number(f.price);
      const stockQty = Number(f.stock);
      if (!Number.isFinite(price) || price <= 0) throw new Error("Enter a valid product price greater than ₹0.");
      if (!Number.isInteger(stockQty) || stockQty < 0 || (inStock && stockQty < 1)) throw new Error("Enter at least 1 item in stock, or switch In stock off.");
      if (imageFile) await api.uploadProductImage(draftId, imageFile);
      const productName = f.brand.trim() && !f.name.toLowerCase().includes(f.brand.trim().toLowerCase()) ? `${f.brand.trim()} ${f.name.trim()}` : f.name.trim();
      const description = [f.description.trim(), f.category.trim() ? `Category: ${f.category.trim()}` : ""].filter(Boolean).join("\n");
      await api.updateProduct(draftId, { ...body, name: productName, description, price, comparePrice: f.mrp ? Number(f.mrp) : undefined, stockQty: inStock ? stockQty : 0, isActive: true });
      toast.success(`${f.name} added to inventory`); reset(); onCreated();
    } catch (e) { toast.error(e.response ? errorMessage(e) : e.message); }
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent data-testid="scan-product-modal" className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold tracking-tight"><ScanLine className="h-5 w-5" />Scan to add product</DialogTitle>
          <DialogDescription>One photo of the pack — Blip AI reads name, brand, size, MRP and barcode.</DialogDescription>
        </DialogHeader>
        <button data-testid="scan-capture-btn" onClick={() => input.current.click()} disabled={busy}
          className="group relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl bg-[#22252A] text-[#F7F8F7]">
          {photo && <img src={photo} alt="Scanned product" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
          <span className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed border-[#F7F8F7]/40" />
          {busy && !f && <span className="scan-line pointer-events-none absolute inset-x-6 h-0.5 bg-indigo-400 shadow-[0_0_16px_4px_rgba(240,154,42,.7)]" />}
          <span className="relative flex flex-col items-center gap-2 rounded-2xl bg-[#22252A]/60 px-5 py-3 backdrop-blur">
            {busy && !f ? <Loader2 className="h-7 w-7 animate-spin" /> : photo ? <RotateCcw className="h-6 w-6" /> : <Camera className="h-7 w-7" />}
            <span className="text-sm font-semibold">{busy && !f ? "Blip AI is reading the pack…" : photo ? "Scan again" : "Tap to open camera"}</span>
          </span>
        </button>
        <input ref={input} data-testid="scan-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" className="hidden" onChange={scan} />
        {f && (
          <div data-testid="scan-result" className="space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700"><Sparkles className="h-3.5 w-3.5" />Auto-filled{f.confidence != null ? ` · ${Math.round(f.confidence * 100)}% sure` : ""} — edit anything</p>
            <div className="grid grid-cols-2 gap-3">
              {FIELDS.map(([k, label, span]) => (
                <label key={k} className={span === 2 ? "col-span-2" : ""}>
                  <span className="mb-1 block text-[11px] font-medium text-[#6D7578]">{label}</span>
                  <input data-testid={`scan-field-${k}`} value={f[k]} inputMode={["price", "mrp", "stock"].includes(k) ? "decimal" : undefined} onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))} className={cls} />
                </label>
              ))}
              <label className="col-span-2 flex items-center justify-between rounded-xl border border-[#CFD6D4] px-3 py-2 text-sm text-[#353B3E]">
                In stock <Switch data-testid="scan-field-in-stock" checked={f.in_stock} onCheckedChange={(v) => setF((s) => ({ ...s, in_stock: v }))} className="data-[state=checked]:bg-[#22252A]" />
              </label>
            </div>
            <Btn data-testid="scan-add-btn" disabled={busy || !f.name.trim() || !f.price} onClick={add} className="w-full">{busy ? "Adding…" : "Add to inventory"}</Btn>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
