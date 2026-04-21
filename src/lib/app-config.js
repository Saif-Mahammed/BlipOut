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
  FAVORITE_STORES: "blipout_favorite_stores",
  STORE_REVIEWS: "blipout_store_reviews",
  USER_PROFILE_CACHE: "blipout_user_profile_cache",
  CART: "blipout_cart",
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
