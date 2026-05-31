export const APP_NAME = "BlipOut";

export const USER_ROLES = {
  CUSTOMER: "customer",
  STORE_OWNER: "store_owner",
  ADMIN: "admin",
  LOCAL_MOBILITY_PROVIDER: "local_mobility_provider",
  THELA_VENDOR: "thela_vendor",
};

export const PRODUCT_SURFACES = {
  CONSUMER: {
    product: "BlipOut Consumer",
    purpose: "Customers ordering",
    domain: "blipout.com",
    app: "Main Play Store app",
    role: USER_ROLES.CUSTOMER,
    pathBase: "/",
    logoPath: "/brand/blipout-consumer.png",
    manifestPath: "/manifest-consumer.json",
  },
  MERCHANT: {
    product: "BlipOut Merchant",
    purpose: "Store owners",
    domain: "blipout.com",
    app: "Merchant app",
    role: USER_ROLES.STORE_OWNER,
    pathBase: "/merchant",
    logoPath: "/brand/blipout-merchant.png",
    manifestPath: "/manifest-merchant.json",
  },
  VENDOR: {
    product: "BlipOut Vendor",
    purpose: "Small vendors/street vendors",
    domain: "blipout.com",
    app: "Vendor Lite app",
    role: USER_ROLES.THELA_VENDOR,
    pathBase: "/vendor",
    logoPath: "/brand/blipout-vendor.png",
    manifestPath: "/manifest-vendor.json",
  },
  DELIVERY: {
    product: "BlipOut Delivery",
    purpose: "Riders/Chela",
    domain: "driver.blipout.com",
    app: "Delivery partner app",
    role: USER_ROLES.LOCAL_MOBILITY_PROVIDER,
    pathBase: "/driver",
    logoPath: "/brand/blipout-driver.png",
    manifestPath: "/manifest-driver.json",
  },
};

export const PRODUCT_DOMAINS = Object.values(PRODUCT_SURFACES).map((surface) => surface.domain);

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
  PLATFORM_HOME: "/platform",
  PRODUCT_LOGIN: "/login",
  PRODUCT_SIGNUP: "/signup",
  PRODUCT_APP: "/app",
  MERCHANT_HOME: "/merchant",
  MERCHANT_LOGIN: "/merchant/login",
  MERCHANT_SIGNUP: "/merchant/signup",
  MERCHANT_APP: "/merchant/app",
  VENDOR_HOME: "/vendor",
  VENDOR_LOGIN: "/vendor/login",
  VENDOR_SIGNUP: "/vendor/signup",
  VENDOR_APP: "/vendor/app",
  DRIVER_HOME: "/driver",
  DRIVER_LOGIN: "/driver/login",
  DRIVER_SIGNUP: "/driver/signup",
  DRIVER_APP: "/driver/app",
  CUSTOMER_HOME: "/customers",
  STORE_OWNER_HOME: "/store-owners",
  DELIVERY_PARTNER_HOME: "/delivery-partners",
  THELA_VENDOR_HOME: "/small-vendors",
  CALLBACK: "/callback",
  LOGIN_CUSTOMER: "/login-customer",
  LOGIN_STORE: "/login-store",
  LOGIN_PARTNER: "/login-partner",
  LOGIN_THELA: "/login-thela",
  SIGNUP: "/signup",
  SIGNUP_CUSTOMER: "/signup-customer",
  SIGNUP_STORE: "/signup-store",
  SIGNUP_PARTNER: "/signup-delivery-partner",
  SIGNUP_THELA: "/signup-small-vendor",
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
  WAITLIST: "/waitlist",
  NOT_FOUND: "*",
};

export function getHomeRoute(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return ROUTES.STORE_OWNER_HOME;
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return ROUTES.DELIVERY_PARTNER_HOME;
    case USER_ROLES.THELA_VENDOR:
      return ROUTES.THELA_VENDOR_HOME;
    case USER_ROLES.CUSTOMER:
    default:
      return ROUTES.CUSTOMER_HOME;
  }
}

export function getLoginRoute(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return ROUTES.LOGIN_STORE;
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return ROUTES.LOGIN_PARTNER;
    case USER_ROLES.THELA_VENDOR:
      return ROUTES.LOGIN_THELA;
    case USER_ROLES.CUSTOMER:
    default:
      return ROUTES.LOGIN_CUSTOMER;
  }
}

export function getSignupRoute(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return ROUTES.SIGNUP_STORE;
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return ROUTES.SIGNUP_PARTNER;
    case USER_ROLES.THELA_VENDOR:
      return ROUTES.SIGNUP_THELA;
    case USER_ROLES.CUSTOMER:
    default:
      return ROUTES.SIGNUP_CUSTOMER;
  }
}

export function getProductSurfaceForHost(hostname) {
  const normalizedHost = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");

  return Object.values(PRODUCT_SURFACES).find((surface) => surface.domain === normalizedHost) || null;
}

export function getRoleForProductHost(hostname) {
  return getProductSurfaceForHost(hostname)?.role || null;
}

export function getProductSurfaceForPath(pathname) {
  const normalizedPath = String(pathname || "/").trim().toLowerCase() || "/";

  if (normalizedPath === "/") {
    return PRODUCT_SURFACES.CONSUMER;
  }

  return Object.values(PRODUCT_SURFACES)
    .filter((surface) => surface.pathBase && surface.pathBase !== "/")
    .sort((a, b) => b.pathBase.length - a.pathBase.length)
    .find((surface) => {
      const base = surface.pathBase.toLowerCase();
      return normalizedPath === base || normalizedPath.startsWith(`${base}/`);
    }) || null;
}

export function getRoleForProductPath(pathname) {
  return getProductSurfaceForPath(pathname)?.role || null;
}

export function getCurrentProductSurface() {
  if (typeof window === "undefined") return null;
  return getProductSurfaceForPath(window.location.pathname) || getProductSurfaceForHost(window.location.hostname);
}

export function getCurrentProductRole() {
  if (typeof window === "undefined") return null;
  return getCurrentProductSurface()?.role || null;
}

export function getProductSurfaceForRole(role) {
  const normalizedRole = normalizeRole(role);
  return Object.values(PRODUCT_SURFACES).find((surface) => surface.role === normalizedRole) || null;
}

export function getProductBaseRoute(role) {
  return getProductSurfaceForRole(role)?.pathBase || ROUTES.HOME;
}

export function getProductHomeRoute(role) {
  return getProductBaseRoute(role);
}

export function getProductLoginRoute(role) {
  const base = getProductBaseRoute(role);
  return base === "/" ? ROUTES.PRODUCT_LOGIN : `${base}/login`;
}

export function getProductSignupRoute(role) {
  const base = getProductBaseRoute(role);
  return base === "/" ? ROUTES.PRODUCT_SIGNUP : `${base}/signup`;
}

export function getProductAppRoute(role) {
  const base = getProductBaseRoute(role);
  return base === "/" ? ROUTES.PRODUCT_APP : `${base}/app`;
}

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
