import { useState, useEffect, useCallback } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { HandHelping, Plus, Sparkles, X } from "lucide-react";
import { DEMO_SYNC_EVENT, emitDemoSync } from "@/lib/demo-state";

const STORAGE_KEY = "blipout_demo_customer_wants";

const DEFAULT_WANTS = [
  {
    id: "w1",
    item: "Kashmiri Saffron",
    note: "Pure grade, small quantity",
    flat: "A-504",
    emoji: "KS",
    votes: 7,
    ts: Date.now() - 40 * 60 * 1000,
  },
  {
    id: "w2",
    item: "Organic Jaggery",
    note: "Will pay ₹95 for 500 g",
    flat: "B-201",
    emoji: "OJ",
    votes: 4,
    ts: Date.now() - 15 * 60 * 1000,
  },
  {
    id: "w3",
    item: "Fresh Methi",
    note: "Need at least 2 bunches",
    flat: "C-103",
    emoji: "FM",
    votes: 3,
    ts: Date.now() - 5 * 60 * 1000,
  },
];

function loadWants() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveWants(wants) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(wants));
  } catch {
    // Ignore storage quota failures in demo mode.
  }
}

function timeAgo(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

const GLYPH_OPTIONS = ["BL", "FM", "EG", "BR", "ML", "OJ", "KS", "VG", "GR", "SP", "MC", "RT"];

export default function WishItGetIt() {
  const [wants, setWants] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ item: "", note: "", flat: "", emoji: "BL" });
  const [voted, setVoted] = useState({});

  const refresh = useCallback(() => {
    const w = loadWants() || DEFAULT_WANTS;
    setWants(w);
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(DEMO_SYNC_EVENT, refresh);
    return () => window.removeEventListener(DEMO_SYNC_EVENT, refresh);
  }, [refresh]);

  const handleVote = (id) => {
    if (voted[id]) return;
    const updated = wants.map((w) => (w.id === id ? { ...w, votes: w.votes + 1 } : w));
    saveWants(updated);
    setWants(updated);
    setVoted((v) => ({ ...v, [id]: true }));
    emitDemoSync();
  };

  const handlePost = () => {
    if (!form.item.trim()) return;
    const newWant = {
      id: `w-${Date.now()}`,
      item: form.item.trim(),
      note: form.note.trim(),
      flat: form.flat.trim() || "Anonymous",
      emoji: form.emoji,
      votes: 1,
      ts: Date.now(),
    };
    const updated = [newWant, ...wants];
    saveWants(updated);
    setWants(updated);
    setForm({ item: "", note: "", flat: "", emoji: "BL" });
    setShowForm(false);
    emitDemoSync();
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#3498DB]"
          >
            <HandHelping size={18} />
          </motion.div>
          <h2 className="text-base font-bold tracking-tight text-[#1e1633]">Wish It, Get It</h2>
          <span className="text-xs text-[#6f7291] font-normal">Neighbours want</span>
        </div>
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1 rounded-full bg-[#6c5ce7] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#5847dc]"
        >
          <Plus size={12} />
          Post a Want
        </motion.button>
      </div>

      {/* Post form */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-3 rounded-2xl border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#f5f2ff_100%)] p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#6c5ce7]" />
                  <span className="text-xs font-semibold text-[#1e1633]">What do you need?</span>
                </div>
                <button onClick={() => setShowForm(false)}>
                  <X size={14} className="text-gray-400" />
                </button>
              </div>

              <div className="flex gap-1.5 mb-3 flex-wrap">
                {GLYPH_OPTIONS.map((e) => (
                  <button
                    key={e}
                    onClick={() => setForm((f) => ({ ...f, emoji: e }))}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-semibold tracking-[0.1em] transition-all ${
                      form.emoji === e ? "bg-[#6c5ce7] scale-110 text-white shadow-sm" : "bg-white border border-[#e8ddd1] text-[#6c5ce7]"
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>

              <input
                className="mb-2 w-full rounded-xl border border-[#d8d3ff] bg-white px-3 py-2 text-sm text-[#1e1633] placeholder-gray-400 outline-none focus:border-[#6c5ce7]"
                placeholder="Item name (e.g. Organic Turmeric)"
                value={form.item}
                onChange={(e) => setForm((f) => ({ ...f, item: e.target.value }))}
              />
              <input
                className="mb-2 w-full rounded-xl border border-[#d8d3ff] bg-white px-3 py-2 text-sm text-[#1e1633] placeholder-gray-400 outline-none focus:border-[#6c5ce7]"
                placeholder="Note / price you'll pay (optional)"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
              <div className="flex gap-2">
                <input
                  className="flex-1 rounded-xl border border-[#d8d3ff] bg-white px-3 py-2 text-sm text-[#1e1633] placeholder-gray-400 outline-none focus:border-[#6c5ce7]"
                  placeholder="Flat / block (e.g. B-202)"
                  value={form.flat}
                  onChange={(e) => setForm((f) => ({ ...f, flat: e.target.value }))}
                />
                <motion.button
                  whileTap={{ scale: 0.92 }}
                  onClick={handlePost}
                  disabled={!form.item.trim()}
                  className="rounded-xl bg-[#6c5ce7] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Post
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Want cards */}
      <div className="space-y-2">
        <AnimatePresence>
          {wants.slice(0, 5).map((w, i) => (
            <motion.div
              key={w.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-center gap-3 rounded-2xl border border-[#d8d3ff] bg-white px-3.5 py-3 shadow-sm"
            >
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-[#d8d3ff] bg-[#f5f6fa] text-[10px] font-semibold tracking-[0.12em] text-[#6C5CE7]">
                {w.emoji}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#1e1633] truncate">{w.item}</p>
                {w.note && (
                  <p className="text-xs text-[#6f7291] truncate">{w.note}</p>
                )}
                <p className="mt-0.5 text-xs text-[#a0a4b8]">
                  {w.flat} · {timeAgo(w.ts)}
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.85 }}
                onClick={() => handleVote(w.id)}
                className={`flex-shrink-0 flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 transition-colors ${
                  voted[w.id]
                    ? "bg-[#6c5ce7] text-white"
                    : "bg-[#f1eeff] text-[#6c5ce7] hover:bg-[#e8e2ff]"
                }`}
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] leading-none">
                  Vote
                </span>
                <span className="text-xs font-bold leading-none">{w.votes}</span>
              </motion.button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
