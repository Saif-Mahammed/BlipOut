import { STORAGE_KEYS } from "@/lib/app-config";

export const DEMO_DEFAULT_WALLET_BALANCE = 1000;
export const DEMO_DEFAULT_OWNER_WALLET_BALANCE = 2500;
export const DEMO_SYNC_EVENT = "blipout-demo-sync";
export const DEMO_LINKED_STORE_ID = 1;
export const DEMO_STATE_VERSION = "2026-04-13-wallet-fix-v5";

const buildEmojiPlaceholderImage = (emoji) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700"><defs><linearGradient id="g" x1="0%" x2="100%" y1="0%" y2="100%"><stop offset="0%" stop-color="#fff7ef"/><stop offset="100%" stop-color="#f1e3d5"/></linearGradient></defs><rect width="900" height="700" rx="48" fill="url(#g)"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" font-size="220">${emoji || "📦"}</text></svg>`
  )}`;

const demoDefaultStoreInventory = [
  {
    id: "PRD-001",
    name: "Premium Basmati Rice",
    status: "In Stock",
    stockLevel: 85,
    lastRestocked: "2025-03-28",
    shelfLife: "365 days",
    category: "Grains",
    price: "110 units/kg",
    supplier: "Golden Grain Co.",
    purchaseDate: "2024-07-15",
    image: "🌾",
    imageUrl: buildEmojiPlaceholderImage("🌾"),
  },
  {
    id: "PRD-002",
    name: "Organic Toor Dal",
    status: "Low Stock",
    stockLevel: 32,
    lastRestocked: "2025-04-05",
    shelfLife: "240 days",
    category: "Pulses",
    price: "140 units/kg",
    supplier: "Harvest Pantry",
    purchaseDate: "2024-08-20",
    image: "🫘",
    imageUrl: buildEmojiPlaceholderImage("🫘"),
  },
  {
    id: "PRD-003",
    name: "Whole Wheat Bread",
    status: "Out of Stock",
    stockLevel: 0,
    lastRestocked: "2025-04-10",
    shelfLife: "5 days",
    category: "Bakery",
    price: "40 units/loaf",
    supplier: "City Bakers",
    purchaseDate: "2023-12-10",
    image: "🍞",
    imageUrl: buildEmojiPlaceholderImage("🍞"),
  },
  {
    id: "PRD-004",
    name: "Premium Coffee",
    status: "In Stock",
    stockLevel: 72,
    lastRestocked: "2025-03-15",
    shelfLife: "180 days",
    category: "Beverages",
    price: "250 units/pack",
    supplier: "Mountain Brew Co.",
    purchaseDate: "2024-11-03",
    image: "☕",
    imageUrl: buildEmojiPlaceholderImage("☕"),
  },
  {
    id: "PRD-005",
    name: "Cold-Pressed Coconut Oil",
    status: "In Stock",
    stockLevel: 91,
    lastRestocked: "2025-04-01",
    shelfLife: "270 days",
    category: "Oils",
    price: "290 units/bottle",
    supplier: "Coastal Press",
    purchaseDate: "2025-01-15",
    image: "🥥",
    imageUrl: buildEmojiPlaceholderImage("🥥"),
  },
  {
    id: "PRD-006",
    name: "Farm Fresh Eggs",
    status: "In Stock",
    stockLevel: 65,
    lastRestocked: "2025-04-02",
    shelfLife: "21 days",
    category: "Dairy",
    price: "80 units/dozen",
    supplier: "Happy Hens Farm",
    purchaseDate: "2025-04-02",
    image: "🥚",
    imageUrl: buildEmojiPlaceholderImage("🥚"),
  },
];

function readJson(key, fallback) {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(key, JSON.stringify(value));
}

export function emitDemoSync() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DEMO_SYNC_EVENT));
  }
}

export function getDemoWalletBalance() {
  if (typeof window === "undefined") {
    return DEMO_DEFAULT_WALLET_BALANCE;
  }

  const raw = localStorage.getItem(STORAGE_KEYS.DEMO_WALLET_BALANCE);
  if (!raw) {
    localStorage.setItem(
      STORAGE_KEYS.DEMO_WALLET_BALANCE,
      String(DEMO_DEFAULT_WALLET_BALANCE)
    );
    return DEMO_DEFAULT_WALLET_BALANCE;
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : DEMO_DEFAULT_WALLET_BALANCE;
}

export function setDemoWalletBalance(amount) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(STORAGE_KEYS.DEMO_WALLET_BALANCE, String(amount));
  emitDemoSync();
}

export function getDemoOwnerWalletBalance() {
  if (typeof window === "undefined") {
    return DEMO_DEFAULT_OWNER_WALLET_BALANCE;
  }

  const raw = localStorage.getItem(STORAGE_KEYS.DEMO_OWNER_WALLET_BALANCE);
  if (!raw) {
    localStorage.setItem(
      STORAGE_KEYS.DEMO_OWNER_WALLET_BALANCE,
      String(DEMO_DEFAULT_OWNER_WALLET_BALANCE)
    );
    return DEMO_DEFAULT_OWNER_WALLET_BALANCE;
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : DEMO_DEFAULT_OWNER_WALLET_BALANCE;
}

export function setDemoOwnerWalletBalance(amount) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(STORAGE_KEYS.DEMO_OWNER_WALLET_BALANCE, String(amount));
  emitDemoSync();
}

export function getDemoScheduledOrders(fallback = []) {
  return readJson(STORAGE_KEYS.DEMO_SCHEDULED_ORDERS, fallback);
}

export function setDemoScheduledOrders(value) {
  writeJson(STORAGE_KEYS.DEMO_SCHEDULED_ORDERS, value);
  emitDemoSync();
}

export function getDemoPastOrders(fallback = []) {
  return readJson(STORAGE_KEYS.DEMO_PAST_ORDERS, fallback);
}

export function setDemoPastOrders(value) {
  writeJson(STORAGE_KEYS.DEMO_PAST_ORDERS, value);
  emitDemoSync();
}

export function getDemoStoreOrders(fallback = []) {
  return readJson(STORAGE_KEYS.DEMO_STORE_ORDERS, fallback);
}

export function setDemoStoreOrders(value) {
  writeJson(STORAGE_KEYS.DEMO_STORE_ORDERS, value);
  emitDemoSync();
}

export function getDemoUserProfile(fallback = null) {
  return readJson(STORAGE_KEYS.DEMO_USER_PROFILE, fallback);
}

export function setDemoUserProfile(value) {
  writeJson(STORAGE_KEYS.DEMO_USER_PROFILE, value);
  emitDemoSync();
}

export function getDemoStoreSettings(fallback = null) {
  return readJson(STORAGE_KEYS.DEMO_STORE_SETTINGS, fallback);
}

export function setDemoStoreSettings(value) {
  writeJson(STORAGE_KEYS.DEMO_STORE_SETTINGS, value);
  emitDemoSync();
}

export function getDemoStoreInventory(fallback = []) {
  return readJson(STORAGE_KEYS.DEMO_STORE_INVENTORY, fallback);
}

export function setDemoStoreInventory(value) {
  writeJson(STORAGE_KEYS.DEMO_STORE_INVENTORY, value);
  emitDemoSync();
}

export function initializeInvestorDemoState() {
  if (typeof window === "undefined") {
    return;
  }

  const currentVersion = localStorage.getItem(STORAGE_KEYS.DEMO_STATE_VERSION);
  if (currentVersion === DEMO_STATE_VERSION) {
    return;
  }

  localStorage.setItem(
    STORAGE_KEYS.DEMO_WALLET_BALANCE,
    String(DEMO_DEFAULT_WALLET_BALANCE)
  );
  localStorage.setItem(
    STORAGE_KEYS.DEMO_OWNER_WALLET_BALANCE,
    String(DEMO_DEFAULT_OWNER_WALLET_BALANCE) // 2500 prior earnings for demo
  );
  localStorage.setItem(STORAGE_KEYS.DEMO_SCHEDULED_ORDERS, JSON.stringify([]));
  localStorage.setItem(STORAGE_KEYS.DEMO_PAST_ORDERS, JSON.stringify([]));
  localStorage.setItem(STORAGE_KEYS.DEMO_STORE_ORDERS, JSON.stringify([]));
  localStorage.setItem(
    STORAGE_KEYS.DEMO_STORE_SETTINGS,
    JSON.stringify({
      name: "Fresh Basket Market",
      address: "42 Lotus Lane, Tirupati, Andhra Pradesh",
      phone: "+91 9876543210",
      email: "freshbasket@blipout.com",
      operatingHours: "8:00 AM - 9:00 PM",
      deliveryRadius: 10,
      notifications: true,
      autoAccept: false,
    })
  );
  localStorage.setItem(
    STORAGE_KEYS.DEMO_STORE_INVENTORY,
    JSON.stringify(demoDefaultStoreInventory)
  );
  localStorage.setItem(STORAGE_KEYS.DEMO_STATE_VERSION, DEMO_STATE_VERSION);
  emitDemoSync();
}
