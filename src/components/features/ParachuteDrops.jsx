import { useState, useEffect, useCallback } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { CircleDashed, PackageCheck, X } from "lucide-react";
import {
  DEMO_SYNC_EVENT,
  emitDemoSync,
  getDemoWalletBalance,
  setDemoWalletBalance,
} from "@/lib/demo-state";

const STORAGE_KEY = "blipout_demo_flash_drops";

function freshDrops() {
  const now = Date.now();
  return [
    {
      id: "drop-001",
      name: "Alphonso Mangoes",
      subtitle: "1 kg box · Ratnagiri",
      emoji: "AM",
      storeName: "Fresh Basket Market",
      dropPrice: 199,
      originalPrice: 350,
      endsAt: now + 18 * 60 * 1000,
      totalStock: 12,
      remaining: 12,
    },
    {
      id: "drop-002",
      name: "Greek Yogurt",
      subtitle: "400 g · Chilled",
      emoji: "GY",
      storeName: "Fresh Basket Market",
      dropPrice: 38,
      originalPrice: 65,
      endsAt: now + 9 * 60 * 1000,
      totalStock: 20,
      remaining: 20,
    },
  ];
}

function loadDrops() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const live = parsed.filter((d) => d.endsAt > Date.now() && d.remaining > 0);
    return live.length > 0 ? live : null;
  } catch {
    return null;
  }
}

function saveDrops(drops) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drops));
  } catch {
    // Ignore storage quota failures in demo mode.
  }
}

function DropTimer({ endsAt, urgent }) {
  const calc = () => Math.max(0, Math.floor((endsAt - Date.now()) / 1000));
  const [secs, setSecs] = useState(calc);

  useEffect(() => {
    const iv = setInterval(() => setSecs(calc()), 1000);
    return () => clearInterval(iv);
  }, [endsAt]); // eslint-disable-line

  if (secs <= 0) return <span className="text-xs font-bold text-red-500">GONE</span>;

  const m = Math.floor(secs / 60);
  const s = secs % 60;

  return (
    <motion.span
      className={`font-mono text-xs font-bold ${urgent || secs < 120 ? "text-red-500" : "text-white/90"}`}
      animate={secs < 120 ? { scale: [1, 1.1, 1] } : {}}
      transition={{ repeat: Infinity, duration: 0.8 }}
    >
      {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
    </motion.span>
  );
}

function StockBar({ remaining, total }) {
  const pct = total > 0 ? (remaining / total) * 100 : 0;
  const low = pct < 40;
  return (
    <div className="mt-2">
      <div className="flex justify-between mb-1">
        <span className="text-xs text-white/60">Stock</span>
        <span className={`text-xs font-semibold ${low ? "text-red-300" : "text-white/80"}`}>
          {remaining} left
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${low ? "bg-[#e74c3c]" : "bg-[#2ecc71]"}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

export default function ParachuteDrops() {
  const [drops, setDrops] = useState([]);
  const [wallet, setWallet] = useState(() => getDemoWalletBalance());
  const [grabbed, setGrabbed] = useState({});
  const [toast, setToast] = useState(null);

  const refresh = useCallback(() => {
    let d = loadDrops();
    if (!d) {
      d = freshDrops();
      saveDrops(d);
    }
    setDrops(d);
    setWallet(getDemoWalletBalance());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(DEMO_SYNC_EVENT, refresh);
    return () => window.removeEventListener(DEMO_SYNC_EVENT, refresh);
  }, [refresh]);

  const handleGrab = (drop) => {
    const bal = getDemoWalletBalance();
    if (bal < drop.dropPrice) {
      setToast({ type: "err", msg: `Need ₹${drop.dropPrice - bal} more in wallet` });
      setTimeout(() => setToast(null), 3000);
      return;
    }

    setGrabbed((prev) => ({ ...prev, [drop.id]: true }));
    setDemoWalletBalance(bal - drop.dropPrice);

    // Decrement remaining in localStorage
    const updated = drops.map((d) =>
      d.id === drop.id ? { ...d, remaining: Math.max(0, d.remaining - 1) } : d
    );
    saveDrops(updated);
    setDrops(updated);

    setToast({ type: "ok", msg: `${drop.name} grabbed. ₹${drop.dropPrice} deducted.` });
    setTimeout(() => {
      setGrabbed((prev) => ({ ...prev, [drop.id]: false }));
      setToast(null);
    }, 3000);
    emitDemoSync();
  };

  const live = drops.filter((d) => d.endsAt > Date.now() && d.remaining > 0);
  if (live.length === 0) return null;

  return (
    <div className="mb-6">
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`mb-3 flex items-center justify-between rounded-xl px-4 py-2.5 text-sm ${
              toast.type === "ok"
                ? "bg-[#1e1633] text-white"
                : "border border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span>{toast.msg}</span>
            <button onClick={() => setToast(null)} className="ml-3 flex-shrink-0">
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2 mb-3">
        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#fff4de] text-[#F39C12]"
        >
          <CircleDashed size={18} />
        </motion.div>
        <h2 className="text-base font-bold tracking-tight text-[#1e1633]">Parachute Drops</h2>
        <span className="rounded-full bg-[#fdecef] px-2 py-0.5 text-xs font-medium text-[#e74c3c]">
          Flash Only
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
        {live.map((drop) => {
          const pct = Math.round((1 - drop.dropPrice / drop.originalPrice) * 100);
          const isGrabbed = grabbed[drop.id];
          const canBuy = wallet >= drop.dropPrice;
          const urgent = (drop.endsAt - Date.now()) < 3 * 60 * 1000;

          return (
            <motion.div
              key={drop.id}
              layout
              initial={{ opacity: 0, scale: 0.93 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`flex-shrink-0 w-48 rounded-2xl p-4 shadow-md ${
                urgent
                  ? "bg-gradient-to-br from-[#e74c3c] to-[#b7392d]"
                  : "bg-gradient-to-br from-[#8e81f4] via-[#6c5ce7] to-[#4f46c7]"
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/18 text-xs font-semibold tracking-[0.12em] text-white">
                  {String(drop.emoji || "BL").slice(0, 2).toUpperCase()}
                </span>
                <div className="flex flex-col items-end gap-0.5">
                  <span className="rounded-full bg-[#f39c12] px-1.5 py-0.5 text-xs font-black text-white">
                    -{pct}%
                  </span>
                  <div className="flex items-center gap-1">
                    <PackageCheck size={9} className="text-[#ffd36b]" />
                    <DropTimer endsAt={drop.endsAt} urgent={urgent} />
                  </div>
                </div>
              </div>

              <p className="text-xs font-bold text-white mb-0.5 line-clamp-1">{drop.name}</p>
              <p className="text-xs text-white/50 mb-2">{drop.subtitle}</p>

              <div className="flex items-baseline gap-1.5 mb-1">
                <span className="text-base font-black text-[#ffd36b]">₹{drop.dropPrice}</span>
                <span className="text-xs text-white/40 line-through">₹{drop.originalPrice}</span>
              </div>

              <StockBar remaining={drop.remaining} total={drop.totalStock} />

              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={() => handleGrab(drop)}
                disabled={!!isGrabbed}
                className={`mt-3 w-full rounded-xl py-1.5 text-xs font-bold transition-colors ${
                  isGrabbed
                    ? "bg-[#2ecc71] text-white"
                    : canBuy
                    ? "bg-[#f39c12] text-white hover:bg-[#d68910]"
                    : "cursor-not-allowed bg-white/10 text-white/30"
                }`}
              >
                {isGrabbed ? "Added" : canBuy ? "Reserve now" : "Low ₹"}
              </motion.button>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
