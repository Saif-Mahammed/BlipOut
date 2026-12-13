import { Flame } from "lucide-react";
import { inr, todaysSpecials } from "@/lib/normalize";

export const SpecialsStrip = ({ s, max = 2, testid }) => {
  const list = todaysSpecials(s);
  if (!list.length) return null;
  return (
    <div data-testid={testid} className="mt-3 rounded-xl bg-indigo-50 px-3 py-2 ring-1 ring-inset ring-indigo-200/70">
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-700"><Flame className="h-3 w-3" />Today's specials</p>
      <ul className="mt-1 space-y-0.5">
        {list.slice(0, max).map((x, i) => (
          <li key={i} className="flex justify-between gap-2 text-xs text-slate-800"><span className="truncate">{x.name}</span>{x.price != null && <span className="shrink-0 font-semibold tabular-nums">{inr(x.price)}</span>}</li>
        ))}
      </ul>
      {list.length > max && <p className="mt-0.5 text-[11px] font-medium text-indigo-700">+{list.length - max} more</p>}
    </div>
  );
};
