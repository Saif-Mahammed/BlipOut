export const APP_NAME = "BlipOut";

export const USER_ROLES = {
  CUSTOMER: "customer",
  STORE_OWNER: "store_owner",
  ADMIN: "admin",
  LOCAL_MOBILITY_PROVIDER: "local_mobility_provider",
};

export const STORAGE_KEYS = {
  USER_ROLE: "blipout_user_role",
  ROLE_LOCK: "blipout_role_lock",
  USER_LOCATION: "blipout_user_location",
  USER_PREFERENCES: "blipout_user_preferences",
  AUTH_SNAPSHOT: "blipout_auth_snapshot",
  DEMO_WALLET_BALANCE: "blipout_demo_wallet_balance",
  DEMO_SCHEDULED_ORDERS: "blipout_demo_scheduled_orders",
  DEMO_PAST_ORDERS: "blipout_demo_past_orders",
  DEMO_STORE_ORDERS: "blipout_demo_store_orders",
  DEMO_FAVORITE_STORES: "blipout_demo_favorite_stores",
  DEMO_STORE_REVIEWS: "blipout_demo_store_reviews",
  DEMO_USER_PROFILE: "blipout_demo_user_profile",
  DEMO_STORE_SETTINGS: "blipout_demo_store_settings",
  DEMO_STORE_INVENTORY: "blipout_demo_store_inventory",
  DEMO_CART: "blipout_demo_cart",
  DEMO_OWNER_WALLET_BALANCE: "blipout_demo_owner_wallet_balance",
  DEMO_STATE_VERSION: "blipout_demo_state_version",
};

export const ROUTES = {
  HOME: "/",
  CALLBACK: "/callback",
  LOGIN_CUSTOMER: "/login-customer",
  LOGIN_STORE: "/login-store",
  LOGIN_PARTNER: "/login-partner",
  SIGNUP: "/signup",
  USER_DASHBOARD: "/user-dashboard",
  STORE_DASHBOARD: "/store-dashboard",
  DELIVERY_DASHBOARD: "/delivery-dashboard",
  ADMIN_DASHBOARD: "/admin-dashboard",
  DASHBOARD: "/dashboard",
  LOGIN: "/login",
  PROFILE: "/profile",
  SETTINGS: "/settings",
  SUPPORT: "/support",
};

export function normalizeRole(role) {
  if (!role) {
    return USER_ROLES.CUSTOMER;
  }

  const value = String(role).trim().toLowerCase();

  if (value === "user" || value === "customer") {
    return USER_ROLES.CUSTOMER;
  }

  if (
    value === "store_owner" ||
    value === "storeowner" ||
    value === "store owner"
  ) {
    return USER_ROLES.STORE_OWNER;
  }

  if (value === "admin") {
    return USER_ROLES.ADMIN;
  }

  if (
    value === "local_mobility_provider" ||
    value === "delivery_partner" ||
    value === "delivery person"
  ) {
    return USER_ROLES.LOCAL_MOBILITY_PROVIDER;
  }

  return value;
}

export function getDashboardRoute(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return ROUTES.STORE_DASHBOARD;
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return ROUTES.DELIVERY_DASHBOARD;
    case USER_ROLES.ADMIN:
      return ROUTES.ADMIN_DASHBOARD;
    case USER_ROLES.CUSTOMER:
    default:
      return ROUTES.USER_DASHBOARD;
  }
}
