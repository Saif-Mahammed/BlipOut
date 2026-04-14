import { useState, useEffect, useCallback } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { Clock, CupSoda, X } from "lucide-react";
import {
  DEMO_SYNC_EVENT,
  emitDemoSync,
  getDemoWalletBalance,
  setDemoWalletBalance,
} from "@/lib/demo-state";

const STORAGE_KEY = "blipout_demo_deal_windows";

function freshDeals() {
  const now = Date.now();
  return [
    {
      id: "deal-001",
      name: "Evening Tea Bundle",
      emoji: "ET",
      storeName: "Fresh Basket Market",
      dealPrice: 49,
      originalPrice: 75,
      endsAt: now + 2 * 60 * 60 * 1000,
      stock: 20,
    },
    {
      id: "deal-002",
      name: "Basmati Rice 2 kg",
      emoji: "BR",
      storeName: "Fresh Basket Market",
      dealPrice: 165,
      originalPrice: 220,
      endsAt: now + 90 * 60 * 1000,
      stock: 15,
    },
    {
      id: "deal-003",
      name: "Farm Eggs — Dozen",
      emoji: "EG",
      storeName: "Fresh Basket Market",
      dealPrice: 60,
      originalPrice: 80,
      endsAt: now + 45 * 60 * 1000,
      stock: 8,
    },
  ];
}

function loadDeals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const live = parsed.filter((d) => d.endsAt > Date.now());
    return live.length > 0 ? live : null;
  } catch {
    return null;
  }
}

function saveDeals(deals) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
  } catch {
    // Ignore storage quota failures in demo mode.
  }
}

function CountdownTimer({ endsAt }) {
  const calc = () => Math.max(0, Math.floor((endsAt - Date.now()) / 1000));
  const [secs, setSecs] = useState(calc);

  useEffect(() => {
    const iv = setInterval(() => setSecs(calc()), 1000);
    return () => clearInterval(iv);
  }, [endsAt]); // eslint-disable-line

  if (secs <= 0) return <span className="text-xs font-bold text-red-500">Ended</span>;

  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const urgent = secs < 300;

  return (
    <motion.span
      className={`font-mono text-xs font-bold ${urgent ? "text-red-500" : "text-[#6c5ce7]"}`}
      animate={urgent ? { scale: [1, 1.07, 1] } : {}}
      transition={{ repeat: Infinity, duration: 1 }}
    >
      {h > 0 ? `${h}h ` : ""}
      {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
    </motion.span>
  );
}

export default function ShaamKiChai() {
  const [deals, setDeals] = useState([]);
  const [wallet, setWallet] = useState(() => getDemoWalletBalance());
  const [grabbed, setGrabbed] = useState(null);
  const [toast, setToast] = useState(null);

  const refresh = useCallback(() => {
    let d = loadDeals();
    if (!d) {
      d = freshDeals();
      saveDeals(d);
    }
    setDeals(d);
    setWallet(getDemoWalletBalance());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(DEMO_SYNC_EVENT, refresh);
    return () => window.removeEventListener(DEMO_SYNC_EVENT, refresh);
  }, [refresh]);

  const handleBuy = (deal) => {
    const bal = getDemoWalletBalance();
    if (bal < deal.dealPrice) {
      setToast({ type: "err", msg: `Need ₹${deal.dealPrice - bal} more in your wallet` });
      setTimeout(() => setToast(null), 3200);
      return;
    }
    setGrabbed(deal.id);
    setDemoWalletBalance(bal - deal.dealPrice);
    setToast({ type: "ok", msg: `${deal.name} ordered. ₹${deal.dealPrice} deducted.` });
    setTimeout(() => {
      setGrabbed(null);
      setToast(null);
    }, 3200);
    emitDemoSync();
  };

  const live = deals.filter((d) => d.endsAt > Date.now());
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
          animate={{ rotate: [0, -8, 8, 0] }}
          transition={{ repeat: Infinity, duration: 2.5 }}
          className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#fff4de] text-[#F39C12]"
        >
          <CupSoda size={18} />
        </motion.div>
        <h2 className="text-base font-bold tracking-tight text-[#1e1633]">Shaam Ki Chai</h2>
        <span className="rounded-full bg-[#f1eeff] px-2 py-0.5 text-xs font-medium text-[#6c5ce7]">
          Time Deals
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
        {live.map((deal) => {
          const pct = Math.round((1 - deal.dealPrice / deal.originalPrice) * 100);
          const isGrabbed = grabbed === deal.id;
          const canBuy = wallet >= deal.dealPrice;

          return (
            <motion.div
              key={deal.id}
              layout
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-shrink-0 w-44 rounded-2xl border border-[#d9d0ff] bg-gradient-to-br from-[#ffffff] to-[#f1edff] p-4 shadow-sm"
            >
              <div className="mb-2 flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f1eeff] text-xs font-semibold tracking-[0.12em] text-[#6C5CE7]">
                  {String(deal.emoji || "BL").slice(0, 2).toUpperCase()}
                </span>
                <span className="rounded-full bg-[#e9fbf1] px-1.5 py-0.5 text-xs font-bold text-[#2ecc71]">
                  -{pct}%
                </span>
              </div>
              <p className="mb-0.5 line-clamp-2 text-xs font-semibold text-[#1e1633]">{deal.name}</p>
              <p className="mb-2 text-xs text-[#6f7291]">{deal.storeName}</p>
              <div className="mb-3 flex items-center gap-1.5">
                <span className="text-sm font-bold text-[#6c5ce7]">₹{deal.dealPrice}</span>
                <span className="text-xs text-[#a0a4b8] line-through">₹{deal.originalPrice}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Clock size={10} className="text-[#a0a4b8]" />
                  <CountdownTimer endsAt={deal.endsAt} />
                </div>
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={() => handleBuy(deal)}
                  disabled={isGrabbed}
                  className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isGrabbed
                      ? "bg-[#2ecc71] text-white"
                      : canBuy
                      ? "bg-[#6c5ce7] text-white hover:bg-[#5847dc]"
                      : "cursor-not-allowed bg-[#eef0f7] text-[#a0a4b8]"
                  }`}
                >
                  {isGrabbed ? "Added" : canBuy ? "Buy now" : "Low ₹"}
                </motion.button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
