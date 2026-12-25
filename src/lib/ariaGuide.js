export const ARIA_GUIDE_EVENT = "blipout:aria-guide";
export const ARIA_GUIDE_CLEAR_EVENT = "blipout:aria-guide-clear";

export const ARIA_GUIDE_TARGETS = {
  "location-picker": {
    selector: '[data-testid="location-picker-btn"], [data-testid="set-location-cta"]',
    route: "/shop",
    title: "Set your area",
    message: "Tap here to detect your GPS location or search your neighbourhood.",
  },
  "open-now-tile": {
    selector: '[data-aria-target="open-now-tile"], [data-testid="hero-open-now-btn"]',
    route: "/shop",
    title: "Open stores now",
    message: "Tap here to jump straight to stores open right now.",
  },
  "open-map-btn": {
    selector: '[data-aria-target="open-map-btn"], [data-testid="view-map"]',
    route: "/shop",
    title: "Live map view",
    message: "Tap here to see nearby shops and street carts on the map.",
  },
  "store-list": {
    selector: '[data-aria-target="store-list"], [data-testid="store-list"]',
    route: "/shop",
    title: "Shops & street carts",
    message: "Tap any row to open its store page directly.",
  },
  "popular-nearby": {
    selector: '[data-aria-target="popular-nearby"], [data-testid="product-grid"]',
    route: "/shop",
    title: "In-stock items nearby",
    message: "Only available items show here. Tap + Add to drop one in your cart.",
  },
  "cart-btn": {
    selector: '[data-testid="cart-btn"], [data-testid="tab-cart"]',
    title: "Your cart",
    message: "Tap here to review items and pay with Razorpay or Wallet.",
  },
  "orders-tab": {
    selector: '[data-testid="tab-orders"], [data-testid="nav-orders"]',
    title: "Your orders",
    message: "Track active orders, delivery codes, and past receipts here.",
  },
  "notif-bell": {
    selector: '[data-testid="notif-bell"]',
    title: "Notifications",
    message: "Check order updates, messages, and incoming calls here.",
  },
  "store-open-switch": {
    selector: '[data-aria-target="store-open-switch"], [data-testid="store-open-switch"]',
    route: "/store?tab=storefront",
    title: "Store open / closed",
    message: "Flip this switch to show or hide your shop to nearby customers.",
  },
  "store-delivery-switch": {
    selector: '[data-aria-target="store-delivery-switch"], [data-testid="store-delivery-switch"]',
    route: "/store?tab=storefront",
    title: "Delivery",
    message: "Turn this on when your store can deliver orders directly.",
  },
  "store-catalog-tab": {
    selector: '[data-testid="nav-products"], [data-aria-target="store-tab-catalog"]',
    route: "/store?tab=catalog",
    title: "Products & stock",
    message: "Add products, scan barcodes, or update prices and stock here.",
  },
  "store-orders-tab": {
    selector: '[data-testid="nav-orders"], [data-aria-target="store-tab-orders"]',
    route: "/store",
    title: "Order queue",
    message: "Accept pending orders, mark them ready, or assign a rider here.",
  },
  "store-messages-tab": {
    selector: '[data-testid="nav-messages"], [data-aria-target="store-tab-messages"]',
    route: "/store?tab=messages",
    title: "Customer messages",
    message: "Reply to buyer questions and answer incoming calls here.",
  },
  "thela-pin-btn": {
    selector: '[data-testid="nav-live-map"], [data-aria-target="thela-pin-btn"]',
    route: "/thela?tab=map",
    title: "Pin live location",
    message: "Pin where your cart is parked today so nearby customers can find you.",
  },
  "thela-voice-add": {
    selector: '[data-testid="nav-stock"], [data-aria-target="thela-voice-add"]',
    route: "/thela?tab=stock",
    title: "Add cart stock by voice",
    message: "Speak an item, quantity, and price to list it in seconds.",
  },
  "delivery-online-btn": {
    selector: '[data-aria-target="delivery-online-btn"]',
    route: "/delivery",
    title: "Go Online / Offline",
    message: "Tap here to start or pause receiving delivery assignments.",
  },
};

export function triggerAriaGuide(payload) {
  if (typeof window === "undefined" || !payload?.targetId) return;
  window.dispatchEvent(new CustomEvent(ARIA_GUIDE_EVENT, { detail: payload }));
}

export function clearAriaGuide() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ARIA_GUIDE_CLEAR_EVENT));
}
