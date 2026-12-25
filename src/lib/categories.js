export const CATEGORIES = [
  {
    id: "groceries",
    label: "Groceries",
    title: "Groceries & Staples",
    subtitle: "Rice, dal, oils & spices",
    image: "/images/categories/groceries.jpg",
    keywords: ["grocer", "kirana", "staple", "rice", "atta", "dal", "oil", "sugar", "salt", "spice", "masala", "flour", "grain", "pulse", "tea", "coffee"],
  },
  {
    id: "produce",
    label: "Fruits & Veg",
    title: "Fruits & Vegetables",
    subtitle: "Picked fresh today",
    image: "/images/categories/produce.jpg",
    keywords: ["fruit", "veg", "produce", "fresh", "apple", "banana", "mango", "onion", "potato", "tomato", "spinach", "leafy", "sabzi"],
  },
  {
    id: "dairy",
    label: "Dairy & Eggs",
    title: "Dairy, Bread & Eggs",
    subtitle: "Milk, curd, butter & eggs",
    image: "/images/categories/dairy.jpg",
    keywords: ["dairy", "milk", "curd", "dahi", "paneer", "butter", "cheese", "ghee", "egg", "yogurt", "lassi", "buttermilk"],
  },
  {
    id: "snacks",
    label: "Snacks & Drinks",
    title: "Snacks & Beverages",
    subtitle: "Chips, biscuits & juices",
    image: "/images/categories/snacks.jpg",
    keywords: ["snack", "beverage", "chip", "biscuit", "cookie", "namkeen", "drink", "soda", "juice", "water", "cola", "beverage", "noodle", "maggi", "chocolate", "candy"],
  },
  {
    id: "bakery",
    label: "Bakery",
    title: "Bakery & Sweets",
    subtitle: "Croissants, breads & mithai",
    image: "/images/categories/bakery.jpg",
    keywords: ["bake", "bakery", "bread", "cake", "pastry", "bun", "rusk", "puff", "sweet", "mithai", "croissant", "biscotti"],
  },
  {
    id: "fashion",
    label: "Fashion & Beauty",
    title: "Fashion & Beauty",
    subtitle: "Apparel & everyday care",
    image: "/images/categories/fashion.jpg",
    keywords: ["fashion", "cloth", "shirt", "wear", "apparel", "beauty", "cosmetic", "skin", "serum", "cream", "perfume", "makeup", "scarf", "accessory"],
  },
  {
    id: "pharmacy",
    label: "Pharmacy",
    title: "Pharmacy & Wellness",
    subtitle: "Medicines & personal care",
    image: "/images/categories/pharmacy.jpg",
    keywords: ["pharm", "medic", "chemist", "health", "tablet", "syrup", "bandage", "vicks", "balm", "care", "personal", "soap", "shampoo", "toothpaste", "hygiene"],
  },
  {
    id: "essentials",
    label: "Essentials",
    title: "Household & Essentials",
    subtitle: "Home, cleaning & basics",
    image: "/images/categories/essentials.jpg",
    keywords: ["essential", "daily", "household", "stationery", "pencil", "clean", "detergent", "dish", "paper", "tissue", "battery", "home", "kitchen"],
  },
];

export const DEALS_TILE = {
  id: "deals",
  label: "Deals & Savings",
  title: "Deals & Savings",
  subtitle: "Discounts & best prices nearby",
  image: "/images/categories/deals.jpg",
};

export const STREET_CARTS_TILE = {
  id: "thelas",
  label: "Street Carts",
  title: "Live Street Carts",
  subtitle: "Fresh produce & daily stalls",
  image: "/images/categories/street-carts.jpg?v=2",
};

export const DEFAULT_CATEGORY = {
  id: "more",
  label: "More items",
  title: "More From Nearby Shops",
  subtitle: "Everyday neighborhood finds",
  image: "/images/store-fallback.jpg",
  keywords: [],
};

export function classifyProduct(p, store) {
  for (const value of [p?.categorySlug, p?.category, p?.name, store?.category]) {
    const text = String(value || "").trim().toLowerCase();
    if (!text) continue;
    const exact = CATEGORIES.find((c) => [c.id, c.label.toLowerCase(), c.title.toLowerCase()].includes(text));
    if (exact) return exact;
    const words = text.split(/[^\p{L}\p{N}]+/u);
    const match = CATEGORIES.find((c) => c.keywords.some((key) => words.some((word) => word.startsWith(key))));
    if (match) return match;
  }
  return DEFAULT_CATEGORY;
}

export function getCategoryById(id) {
  return id === DEFAULT_CATEGORY.id ? DEFAULT_CATEGORY : CATEGORIES.find((c) => c.id === id) || null;
}
