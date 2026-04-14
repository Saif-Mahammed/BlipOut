import { useState, useEffect, useCallback } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import { Activity } from "lucide-react";
import { DEMO_SYNC_EVENT, getDemoStoreInventory } from "@/lib/demo-state";

function displayGlyph(value, fallback = "BL") {
  if (!value || typeof value !== "string") return fallback;
  return value.startsWith("http") || value.startsWith("data:") ? fallback : value;
}

const FALLBACK_TRENDING = [
  { id: "t1", name: "Farm Fresh Eggs", storeName: "Fresh Basket", emoji: "EG", count: 24 },
  { id: "t2", name: "Organic Toor Dal", storeName: "Fresh Basket", emoji: "TD", count: 18 },
  { id: "t3", name: "Premium Basmati Rice", storeName: "Fresh Basket", emoji: "BR", count: 15 },
  { id: "t4", name: "Coconut Oil", storeName: "Fresh Basket", emoji: "CO", count: 12 },
  { id: "t5", name: "Premium Coffee", storeName: "Fresh Basket", emoji: "CF", count: 9 },
];

function PulseBar({ intensity }) {
  const bars = [0.4, 0.65, 0.9, 1.0, 0.85, 0.6, 0.35];
  return (
    <div className="flex gap-0.5 items-end" style={{ height: 18 }}>
      {bars.map((scale, i) => {
        const h = Math.max(3, Math.round(scale * intensity * 14));
        return (
          <motion.div
            key={i}
            className="w-1 rounded-sm bg-[#6c5ce7]/70"
            style={{ height: h }}
            animate={{ height: [h * 0.65, h, h * 0.65] }}
            transition={{ duration: 0.65 + i * 0.09, repeat: Infinity, ease: "easeInOut" }}
          />
        );
      })}
    </div>
  );
}

export default function BazaarPulse() {
  const deriveTrending = useCallback(() => {
    const inv = getDemoStoreInventory([]);
    if (inv.length > 0) {
      return inv
        .filter((p) => p.stockLevel > 0)
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          storeName: "Fresh Basket Market",
          emoji: displayGlyph(p.image, "BL"),
          count: Math.max(5, 24 - i * 3),
        }))
        .slice(0, 5);
    }
    return FALLBACK_TRENDING;
  }, []);

  const [trending, setTrending] = useState(deriveTrending);

  useEffect(() => {
    const update = () => setTrending(deriveTrending());
    window.addEventListener(DEMO_SYNC_EVENT, update);
    return () => window.removeEventListener(DEMO_SYNC_EVENT, update);
  }, [deriveTrending]);

  const maxCount = Math.max(...trending.map((t) => t.count), 1);

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 1.8 }}
          className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#3498DB]"
        >
          <Activity size={18} />
        </motion.div>
        <h2 className="text-base font-bold tracking-tight text-[#1e1633]">Bazaar Pulse</h2>
        <span className="text-xs text-[#6f7291] font-normal">Hot in your area today</span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
        {trending.map((item, i) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            className="flex-shrink-0 w-36 rounded-2xl border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#f4f1ff_100%)] p-3 shadow-sm cursor-default select-none"
          >
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f1eeff] text-xs font-semibold tracking-[0.12em] text-[#6C5CE7]">
              {String(item.emoji || "BL").slice(0, 2).toUpperCase()}
            </div>
            <p className="text-xs font-semibold text-[#1e1633] mb-0.5 truncate">{item.name}</p>
            <p className="text-xs text-[#6f7291] mb-2 truncate">{item.storeName}</p>
            <div className="flex items-end justify-between gap-1">
              <PulseBar intensity={item.count / maxCount} />
              <span className="text-xs text-[#6f7291] whitespace-nowrap flex-shrink-0">
                {item.count}×
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
