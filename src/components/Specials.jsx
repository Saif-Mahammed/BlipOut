import { Flame, Plus } from "lucide-react";
import { inr, todaysSpecials } from "@/lib/normalize";

export const SpecialsStrip = ({ s, max = 2, testid, products = null, onOrderSpecial = null }) => {
  const list = todaysSpecials(s);
  if (!list.length) return null;

  const findProduct = (specialName) => {
    if (!Array.isArray(products) || !specialName) return null;
    const needle = specialName.trim().toLowerCase();
    return (
      products.find((p) => String(p.name || "").trim().toLowerCase() === needle) ||
      products.find((p) => String(p.name || "").trim().toLowerCase().includes(needle)) ||
      null
    );
  };

  return (
    <div data-testid={testid} className="mt-3 rounded-xl bg-indigo-50 px-3 py-2.5 ring-1 ring-inset ring-indigo-200/70">
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-700"><Flame className="h-3 w-3" />Today&apos;s specials</p>
      <ul className="mt-1.5 space-y-1.5">
        {list.slice(0, max).map((x, i) => {
          const matched = findProduct(x.name);
          const canOrder = Boolean(onOrderSpecial);
          return (
            <li key={i} className="flex items-center justify-between gap-2 text-xs text-[#22252A]">
              <span className="min-w-0 truncate font-medium">{x.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                {x.price != null && <span className="font-semibold tabular-nums">{inr(x.price)}</span>}
                {canOrder && (
                  <button
                    type="button"
                    data-testid={`special-order-${i}`}
                    onClick={() => onOrderSpecial(x, matched)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#22252A] px-2.5 text-[11px] font-semibold text-[#F7F8F7] transition-colors hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" />
                    {matched ? "Add" : "Order"}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {list.length > max && <p className="mt-1 text-[11px] font-medium text-indigo-700">+{list.length - max} more</p>}
    </div>
  );
};
