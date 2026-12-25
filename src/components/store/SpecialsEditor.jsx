import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Flame } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { inr, todaysSpecials } from "@/lib/normalize";
import { Panel } from "@/components/Dash";
import { Btn } from "@/components/Primitives";

const field = "h-11 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-slate-900";

export default function SpecialsEditor({ storeId, store, products = [], onSaved }) {
  const start = todaysSpecials(store);
  const [rows, setRows] = useState(start.length ? start.map((x) => ({ name: x.name, price: x.price ?? "" })) : [{ name: "", price: "" }]);
  const [busy, setBusy] = useState(false);
  const set = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const pickProduct = (i, productId) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    if (!prod) return;
    setRows((r) => r.map((x, j) => (j === i ? { name: prod.name.slice(0, 40), price: String(prod.price ?? "") } : x)));
  };
  const save = async () => {
    const specials = rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), price: r.price === "" ? null : Number(r.price) }));
    const at = new Date().toISOString();
    setBusy(true);
    try { await api.updateStore(storeId, { specials, specials_updated_at: at }); onSaved(specials, at); toast.success(specials.length ? "Today's menu is live for buyers" : "Menu cleared"); }
    catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <Panel title={<span className="flex items-center gap-2"><Flame className="h-4 w-4 text-indigo-500" />Today&apos;s specials</span>} meta="Pick from catalog or type custom" testid="specials-panel">
      <div className="p-4 sm:p-5">
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-slate-100 bg-[#E8ECEB]/70 p-2.5">
            {products.length > 0 && (
              <select
                data-testid={`special-pick-${i}`}
                value={products.find((p) => p.name.slice(0, 40).toLowerCase() === r.name.trim().toLowerCase())?.id || ""}
                onChange={(e) => pickProduct(i, e.target.value)}
                className={`${field} w-full text-xs`}
              >
                <option value="">Select from catalog (optional)…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {inr(p.price)} ({p.stockQty > 0 ? `${p.stockQty} in stock` : "Out of stock"})
                  </option>
                ))}
              </select>
            )}
            <div className="flex gap-2">
              <input data-testid={`special-name-${i}`} value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder="e.g. Mirchi bajji (4 pcs)" maxLength={40} className={`${field} min-w-0 flex-1`} />
              <div className="relative w-28">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                <input data-testid={`special-price-${i}`} value={r.price} onChange={(e) => set(i, "price", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="40" className={`${field} w-full pl-7 tabular-nums`} />
              </div>
              <button type="button" data-testid={`special-remove-${i}`} onClick={() => setRows((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [{ name: "", price: "" }]))} aria-label="Remove" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" data-testid="special-add" disabled={rows.length >= 8} onClick={() => setRows((r) => [...r, { name: "", price: "" }])} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#22252A] disabled:opacity-40"><Plus className="h-4 w-4" />Add item</button>
        <Btn data-testid="specials-save" onClick={save} disabled={busy}>{busy ? "Posting…" : "Post today's menu"}</Btn>
      </div>
      </div>
    </Panel>
  );
}
