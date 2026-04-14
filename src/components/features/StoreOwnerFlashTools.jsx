import { useState } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { BadgePercent, ChevronDown, PackageCheck, X, Zap } from "lucide-react";
import { emitDemoSync } from "@/lib/demo-state";

const DEAL_KEY = "blipout_demo_deal_windows";
const DROP_KEY = "blipout_demo_flash_drops";

function displayGlyph(value, fallback = "BL") {
  if (!value || typeof value !== "string") return fallback;
  return value.startsWith("http") || value.startsWith("data:") ? fallback : value;
}

function Modal({ title, icon, onClose, children }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#f6f3ff_100%)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#f1eeff] text-[#6c5ce7]">
              {icon}
            </span>
            <h3 className="text-base font-bold text-[#1e1633]">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center"
          >
            <X size={14} className="text-gray-500" />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function CreateDealModal({ inventory, onClose }) {
  const [selectedId, setSelectedId] = useState(inventory[0]?.id || "");
  const [discount, setDiscount] = useState(20);
  const [hours, setHours] = useState(2);

  const selected = inventory.find((p) => p.id === selectedId) || inventory[0];
  const originalPrice = selected?.price || 100;
  const dealPrice = Math.round(originalPrice * (1 - discount / 100));

  const handleCreate = () => {
    const now = Date.now();
    try {
      const existing = JSON.parse(localStorage.getItem(DEAL_KEY) || "[]");
      const newDeal = {
        id: `deal-owner-${now}`,
        name: selected?.name || "Product",
        emoji: displayGlyph(selected?.image, "BL"),
        storeName: "Fresh Basket Market",
        dealPrice,
        originalPrice,
        endsAt: now + hours * 60 * 60 * 1000,
        stock: selected?.stockLevel || 10,
      };
      localStorage.setItem(DEAL_KEY, JSON.stringify([...existing, newDeal]));
    } catch {
      // Ignore storage quota failures in demo mode.
    }
    emitDemoSync();
    onClose();
  };

  return (
    <div className="space-y-4">
      {/* Product selector */}
      <div>
        <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Select Product</label>
        <div className="relative">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full appearance-none rounded-xl border border-[#d8d3ff] bg-[#f8f7ff] px-3 py-2.5 pr-8 text-sm text-[#1e1633] outline-none focus:border-[#6c5ce7]"
          >
            {inventory.map((p) => (
              <option key={p.id} value={p.id}>
                {displayGlyph(p.image, "BL")} {p.name} — ₹{p.price}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-3 text-gray-400 pointer-events-none" />
        </div>
      </div>

      {/* Discount slider */}
      <div>
        <div className="flex justify-between mb-1.5">
          <label className="text-xs font-semibold text-gray-500">Discount</label>
          <span className="text-xs font-bold text-[#6c5ce7]">{discount}% off → ₹{dealPrice}</span>
        </div>
        <input
          type="range"
          min={5}
          max={60}
          step={5}
          value={discount}
          onChange={(e) => setDiscount(Number(e.target.value))}
          className="w-full accent-[#6c5ce7]"
        />
        <div className="flex justify-between text-xs text-gray-300 mt-0.5">
          <span>5%</span><span>60%</span>
        </div>
      </div>

      {/* Duration */}
      <div>
        <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Duration</label>
        <div className="flex gap-2">
          {[1, 2, 4, 6].map((h) => (
            <button
              key={h}
              onClick={() => setHours(h)}
              className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors ${
                hours === h
                  ? "bg-[#6c5ce7] text-white border-[#6c5ce7]"
                  : "bg-white text-gray-500 border-[#d8d3ff]"
              }`}
            >
              {h}h
            </button>
          ))}
        </div>
      </div>

      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={handleCreate}
        className="w-full rounded-2xl bg-[#6c5ce7] py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#5847dc]"
      >
        Launch Deal
      </motion.button>
    </div>
  );
}

function CreateDropModal({ inventory, onClose }) {
  const [selectedId, setSelectedId] = useState(inventory[0]?.id || "");
  const [discount, setDiscount] = useState(35);
  const [minutes, setMinutes] = useState(15);
  const [qty, setQty] = useState(10);

  const selected = inventory.find((p) => p.id === selectedId) || inventory[0];
  const originalPrice = selected?.price || 100;
  const dropPrice = Math.round(originalPrice * (1 - discount / 100));

  const handleCreate = () => {
    const now = Date.now();
    try {
      const existing = JSON.parse(localStorage.getItem(DROP_KEY) || "[]");
      const newDrop = {
        id: `drop-owner-${now}`,
        name: selected?.name || "Product",
        subtitle: `${qty} units · Flash`,
        emoji: displayGlyph(selected?.image, "BL"),
        storeName: "Fresh Basket Market",
        dropPrice,
        originalPrice,
        endsAt: now + minutes * 60 * 1000,
        totalStock: qty,
        remaining: qty,
      };
      localStorage.setItem(DROP_KEY, JSON.stringify([...existing, newDrop]));
    } catch {
      // Ignore storage quota failures in demo mode.
    }
    emitDemoSync();
    onClose();
  };

  return (
    <div className="space-y-4">
      {/* Product selector */}
      <div>
        <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Select Product</label>
        <div className="relative">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full appearance-none rounded-xl border border-[#d8d3ff] bg-[#f8f7ff] px-3 py-2.5 pr-8 text-sm text-[#1e1633] outline-none focus:border-[#6c5ce7]"
          >
            {inventory.map((p) => (
              <option key={p.id} value={p.id}>
                {displayGlyph(p.image, "BL")} {p.name} — ₹{p.price}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-3 text-gray-400 pointer-events-none" />
        </div>
      </div>

      {/* Flash discount */}
      <div>
        <div className="flex justify-between mb-1.5">
          <label className="text-xs font-semibold text-gray-500">Flash Discount</label>
          <span className="text-xs font-bold text-red-500">{discount}% off → ₹{dropPrice}</span>
        </div>
        <input
          type="range"
          min={10}
          max={70}
          step={5}
          value={discount}
          onChange={(e) => setDiscount(Number(e.target.value))}
          className="w-full accent-red-500"
        />
      </div>

      {/* Duration */}
      <div>
        <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Active for</label>
        <div className="flex gap-2">
          {[5, 10, 15, 30].map((m) => (
            <button
              key={m}
              onClick={() => setMinutes(m)}
              className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors ${
                minutes === m
                  ? "bg-red-500 text-white border-red-500"
                  : "bg-white text-gray-500 border-[#d8d3ff]"
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
      </div>

      {/* Quantity */}
      <div>
        <label className="text-xs font-semibold text-gray-500 mb-1.5 block">Units Available</label>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setQty((q) => Math.max(1, q - 5))}
            className="h-9 w-9 rounded-xl border border-[#d8d3ff] text-lg font-bold text-[#1e1633]"
          >
            −
          </button>
          <span className="flex-1 text-center text-lg font-black text-[#1e1633]">{qty}</span>
          <button
            onClick={() => setQty((q) => Math.min(50, q + 5))}
            className="h-9 w-9 rounded-xl border border-[#d8d3ff] text-lg font-bold text-[#1e1633]"
          >
            +
          </button>
        </div>
      </div>

      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={handleCreate}
        className="w-full rounded-2xl bg-gradient-to-r from-[#e74c3c] to-[#c63f31] py-3 text-sm font-bold text-white shadow-sm"
      >
        Launch Flash Drop
      </motion.button>
    </div>
  );
}

export default function StoreOwnerFlashTools({ inventory = [] }) {
  const [modal, setModal] = useState(null); // "deal" | "drop" | null

  // Need at least one product to create deals/drops
  const usableInventory = inventory.filter((p) => p.price > 0);
  if (usableInventory.length === 0) return null;

  return (
    <>
      <div className="mb-5 flex gap-3">
        <motion.button
          whileTap={{ scale: 0.94 }}
          onClick={() => setModal("deal")}
          className="flex-1 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#6c5ce7]/35 bg-[linear-gradient(180deg,#ffffff_0%,#f5f2ff_100%)] py-3 text-sm font-bold text-[#6c5ce7] transition-colors hover:border-[#6c5ce7]"
        >
          <BadgePercent size={15} />
          Create Deal
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.94 }}
          onClick={() => setModal("drop")}
          className="flex-1 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-red-400/40 bg-red-50 py-3 text-sm font-bold text-red-500 hover:border-red-400 transition-colors"
        >
          <Zap size={15} />
          Flash Drop
        </motion.button>
      </div>

      <AnimatePresence>
        {modal === "deal" && (
          <Modal title="Create Time Deal" icon={<BadgePercent size={18} />} onClose={() => setModal(null)}>
            <CreateDealModal inventory={usableInventory} onClose={() => setModal(null)} />
          </Modal>
        )}
        {modal === "drop" && (
          <Modal title="Launch Flash Drop" icon={<PackageCheck size={18} />} onClose={() => setModal(null)}>
            <CreateDropModal inventory={usableInventory} onClose={() => setModal(null)} />
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
