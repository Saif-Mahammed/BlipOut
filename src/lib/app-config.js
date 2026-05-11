export const APP_NAME = "BlipOut";

export const USER_ROLES = {
  CUSTOMER: "customer",
  STORE_OWNER: "store_owner",
  ADMIN: "admin",
  LOCAL_MOBILITY_PROVIDER: "local_mobility_provider",
  THELA_VENDOR: "thela_vendor",
};

export const STORAGE_KEYS = {
  USER_ROLE: "blipout_user_role",
  ROLE_LOCK: "blipout_role_lock",
  USER_LOCATION: "blipout_user_location",
  USER_PREFERENCES: "blipout_user_preferences",
  AUTH_TOKEN: "blipout_auth_token",
  AUTH_SNAPSHOT: "blipout_auth_snapshot",
  FAVORITE_STORES: "blipout_favorite_stores",
  STORE_REVIEWS: "blipout_store_reviews",
  USER_PROFILE_CACHE: "blipout_user_profile_cache",
  CART: "blipout_cart",
  ONBOARDING_DONE: "blipout_onboarding_done",
  PUSH_PROMPT_SHOWN: "push_prompt_shown",
  TNC_ACCEPTED: "blipout_tnc_accepted",
  PRIVACY_ACCEPTED: "blipout_privacy_accepted",
};

export const ROUTES = {
  HOME: "/",
  CALLBACK: "/callback",
  LOGIN_CUSTOMER: "/login-customer",
  LOGIN_STORE: "/login-store",
  LOGIN_PARTNER: "/login-partner",
  LOGIN_THELA: "/login-thela",
  SIGNUP: "/signup",
  FORGOT_PASSWORD: "/forgot-password",
  RESET_PASSWORD: "/reset-password",
  CUSTOMER_ONBOARDING: "/onboarding",
  STORE_OWNER_ONBOARDING: "/store-onboarding",
  THELA_ONBOARDING: "/thela-onboarding",
  USER_DASHBOARD: "/user-dashboard",
  STORE_DASHBOARD: "/store-dashboard",
  DELIVERY_DASHBOARD: "/delivery-dashboard",
  THELA_DASHBOARD: "/thela-dashboard",
  ADMIN_DASHBOARD: "/admin-dashboard",
  ADMIN: "/admin",
  DASHBOARD: "/dashboard",
  LOGIN: "/login",
  PROFILE: "/profile",
  SETTINGS: "/settings",
  SUPPORT: "/support",
  TERMS_CUSTOMER: "/terms/customer",
  TERMS_STORE: "/terms/store-owner",
  TERMS_PARTNER: "/terms/delivery-partner",
  TERMS_THELA: "/terms/thela-vendor",
  PRIVACY: "/privacy",
  PRIVACY_POLICY: "/privacy-policy",
  REFUND_POLICY: "/refund-policy",
  DELETE_ACCOUNT: "/delete-account",
  COMMUNITY: "/community",
  NOT_FOUND: "*",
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

  if (value === "thela_vendor" || value === "thela" || value === "thelavendor") {
    return USER_ROLES.THELA_VENDOR;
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
    case USER_ROLES.THELA_VENDOR:
      return ROUTES.THELA_DASHBOARD;
    case USER_ROLES.CUSTOMER:
    default:
      return ROUTES.USER_DASHBOARD;
  }
}
