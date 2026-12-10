import { env } from "@/lib/env";
import { ROUTES, STORAGE_KEYS, USER_ROLES, normalizeRole } from "@/lib/app-config";
import { readAuthSnapshot } from "@/lib/auth-storage";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { reportFrontendError } from "@/lib/error-reporting";

export function isLocalApiUrl() {
  const localHost = ["local", "host"].join("");
  const loopbackHost = ["127", "0", "0", "1"].join(".");

  return (
    env.enableDevAuthBypass &&
    (env.apiUrl.includes(localHost) || env.apiUrl.includes(loopbackHost))
  );
}

function readAuthToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
}

function clearStoredAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.AUTH_SNAPSHOT);
  localStorage.removeItem(STORAGE_KEYS.USER_ROLE);
  localStorage.removeItem(STORAGE_KEYS.ROLE_LOCK);
}

function isProtectedApiPath(path) {
  return path.startsWith("/api/v1/") && !path.startsWith("/api/v1/public/");
}

function getLoginRouteForStoredRole() {
  const role = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));
  if (role === USER_ROLES.STORE_OWNER || role === USER_ROLES.THELA_VENDOR) return ROUTES.LOGIN_STORE;
  return ROUTES.LOGIN_CUSTOMER;
}

function recoverFromUnauthorizedApi(path) {
  if (typeof window === "undefined" || !isProtectedApiPath(path)) return;
  const loginRoute = getLoginRouteForStoredRole();
  clearStoredAuthSession();
  if (window.location.pathname !== loginRoute) {
    window.location.assign(loginRoute);
  }
}

function readLanguagePreference() {
  if (typeof window === "undefined") return "en";
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER_PREFERENCES);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed.languageCode || parsed.language || localStorage.getItem("blipout_language") || "en";
  } catch {
    return localStorage.getItem("blipout_language") || "en";
  }
}

function extractApiError(payload, status) {
  const error = payload?.error;
  const message =
    (typeof error === "object" && error?.message) ||
    (typeof error === "string" && error) ||
    payload?.message ||
    `Request failed with status ${status}`;
  const apiError = new Error(getFriendlyErrorMessage({ ...payload, message, status }));
  apiError.status = status;
  apiError.code = typeof error === "object" ? error?.code : payload?.code;
  apiError.requestId = typeof error === "object" ? error?.requestId : payload?.requestId;
  apiError.details = typeof error === "object" ? error?.details : payload?.details;
  return apiError;
}

function buildDevAuthHeaders(roleOverride) {
  const snapshot = readAuthSnapshot();
  const role =
    roleOverride ||
    normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)) ||
    USER_ROLES.CUSTOMER;
  const devIdentityByRole = {
    [USER_ROLES.CUSTOMER]: {
      userId: "local-customer",
      email: "customer@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "BlipOut Customer",
    },
    [USER_ROLES.STORE_OWNER]: {
      userId: "local-store_owner",
      email: "owner@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "BlipOut Store Owner",
    },
    [USER_ROLES.THELA_VENDOR]: {
      userId: "local-thela_vendor",
      email: "thela@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "BlipOut Thela Seller",
    },
  };
  const devIdentity = devIdentityByRole[role] || devIdentityByRole[USER_ROLES.CUSTOMER];

  return {
    "x-dev-user-id": devIdentity.userId,
    "x-dev-email":
      snapshot?.primaryEmailAddress?.emailAddress ||
      snapshot?.email ||
      devIdentity.email,
    "x-dev-name": devIdentity.name,
    "x-dev-role": role,
  };
}

export async function apiRequest(path, { method = "GET", headers = {}, body, role, timeoutMs = 20000 } = {}) {
  const requestRole =
    role ||
    normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)) ||
    USER_ROLES.CUSTOMER;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const useDevBypass = env.enableDevAuthBypass && isLocalApiUrl();
  const separator = path.includes("?") ? "&" : "?";
  const pathWithRole = useDevBypass
    ? `${path}${path.includes("devRole=") ? "" : `${separator}devRole=${encodeURIComponent(requestRole)}`}`
    : path;

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let response;
  try {
    response = await fetch(`${env.apiUrl}${pathWithRole}`, {
    method,
    cache: "no-store",
    credentials: "include",
    signal: controller?.signal,
    headers: {
      Accept: "application/json",
      "Accept-Language": readLanguagePreference(),
      ...(useDevBypass ? buildDevAuthHeaders(requestRole) : {}),
      ...(!useDevBypass && readAuthToken()
        ? { Authorization: `Bearer ${readAuthToken()}` }
        : {}),
      ...headers,
      ...(!isFormData && body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Request took too long. Please check your connection and try again.");
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const raw = await response.text();
    let parsed = null;

    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    if (parsed) {
      const apiError = extractApiError(parsed, response.status);
      if (response.status === 401) {
        recoverFromUnauthorizedApi(path);
      }
      if (response.status >= 500) {
        reportFrontendError(apiError, {
          source: "api_error",
          route: path,
          status: response.status,
          requestId: apiError.requestId,
          severity: "high",
        });
      }
      throw apiError;
    }

    {
      const apiError = new Error(
        getFriendlyErrorMessage(raw || `Request failed with status ${response.status}`),
      );
      apiError.status = response.status;
      if (response.status === 401) {
        recoverFromUnauthorizedApi(path);
      }
      if (response.status >= 500) {
        reportFrontendError(apiError, {
          source: "api_error",
          route: path,
          status: response.status,
          severity: "high",
        });
      }
      throw apiError;
    }
  }

  return response.json();
}

export function getBackendHealth() {
  return apiRequest("/api/health");
}

export function registerWithPassword(payload) {
  return apiRequest("/api/v1/public/auth/register", {
    method: "POST",
    body: payload,
  });
}

export function loginWithPassword(payload) {
  return apiRequest("/api/v1/public/auth/login", {
    method: "POST",
    body: payload,
  });
}

export function forgotPassword(phoneOrPayload) {
  const payload =
    phoneOrPayload && typeof phoneOrPayload === "object"
      ? phoneOrPayload
      : { phone: phoneOrPayload };
  return apiRequest("/api/v1/public/auth/forgot-password", {
    method: "POST",
    body: payload,
  });
}

export function resetPassword(tokenOrPayload, newPassword) {
  const payload =
    tokenOrPayload && typeof tokenOrPayload === "object"
      ? tokenOrPayload
      : { token: tokenOrPayload, newPassword };
  return apiRequest("/api/v1/public/auth/reset-password", {
    method: "POST",
    body: payload,
  });
}

export function logoutSession() {
  return apiRequest("/api/v1/auth/logout", {
    method: "POST",
  });
}

export function sendPhoneOtp(payload) {
  return apiRequest("/api/v1/public/auth/otp/phone/send", {
    method: "POST",
    body: payload,
  });
}

export function verifyPhoneOtp(payload) {
  return apiRequest("/api/v1/public/auth/otp/phone/verify", {
    method: "POST",
    body: payload,
  });
}

export function loginWithPhoneOtp(payload) {
  return apiRequest("/api/v1/public/auth/login/phone", {
    method: "POST",
    body: payload,
  });
}

export function registerWithPhoneOtp(payload) {
  return apiRequest("/api/v1/public/auth/register/phone", {
    method: "POST",
    body: payload,
  });
}

export function getSessionProfile(role) {
  return apiRequest("/api/v1/profile/me", { role });
}

export function getTermsStatus(role) {
  return apiRequest("/api/v1/profile/terms-status", { role });
}

export function acceptDpdpNotice(role) {
  return apiRequest("/api/v1/profile/dpdp-notice", {
    method: "POST",
    role,
  });
}

export function updateSessionProfile(payload, role) {
  return apiRequest("/api/v1/profile/me", {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function getSessionBootstrap(role) {
  return apiRequest("/api/v1/profile/bootstrap", { role });
}

export function getDatabaseCart(role) {
  return apiRequest("/api/v1/cart", { role });
}

export function saveDatabaseCart(items, role) {
  return apiRequest("/api/v1/cart", {
    method: "PUT",
    body: { items },
    role,
  });
}

export async function downloadProfileExport(role) {
  const response = await fetch(`${env.apiUrl}/api/v1/profile/export`, {
    credentials: "include",
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Accept-Language": readLanguagePreference(),
      ...(env.enableDevAuthBypass && isLocalApiUrl() ? buildDevAuthHeaders(role) : {}),
      ...(!(env.enableDevAuthBypass && isLocalApiUrl()) && readAuthToken()
        ? { Authorization: `Bearer ${readAuthToken()}` }
        : {}),
    },
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw extractApiError(payload || {}, response.status);
  }

  return response.blob();
}

export async function downloadOrderInvoice(orderId, role, { format = "html", timeoutMs = 20000 } = {}) {
  const requestRole =
    role ||
    normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)) ||
    USER_ROLES.CUSTOMER;
  const useDevBypass = env.enableDevAuthBypass && isLocalApiUrl();
  const search = new URLSearchParams();
  if (format && format !== "html") search.set("format", format);
  if (useDevBypass) search.set("devRole", requestRole);
  const url = `${env.apiUrl}/api/v1/orders/${encodeURIComponent(orderId)}/invoice?${search.toString()}`;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;
  let response;

  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "include",
      signal: controller?.signal,
      headers: {
        Accept: format === "pdf" ? "application/pdf" : "text/html",
        "Accept-Language": readLanguagePreference(),
        ...(useDevBypass ? buildDevAuthHeaders(requestRole) : {}),
        ...(!useDevBypass && readAuthToken()
          ? { Authorization: `Bearer ${readAuthToken()}` }
          : {}),
      },
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Invoice took too long to generate. Please try again.");
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw extractApiError(payload || {}, response.status);
  }

  return response.blob();
}

export function getPublicStores(params = {}) {
  const search = new URLSearchParams();
  if (params.lat != null) search.set("lat", params.lat);
  if (params.lon != null) search.set("lon", params.lon);
  if (params.radius != null) search.set("radius", params.radius);
  if (params.localityId) search.set("localityId", params.localityId);
  if (params.page) search.set("page", params.page);
  if (params.limit) search.set("limit", params.limit);
  if (params.search) search.set("search", params.search);
  if (params.q) search.set("q", params.q);

  return apiRequest(
    `/api/v1/public/stores${search.toString() ? `?${search.toString()}` : ""}`
  );
}

export function getPublicProducts(params = {}) {
  const search = new URLSearchParams();
  if (params.storeId) {
    search.set("storeId", params.storeId);
  }
  if (params.categoryId) {
    search.set("categoryId", params.categoryId);
  }
  if (params.page) search.set("page", params.page);
  if (params.limit) search.set("limit", params.limit);
  if (params.search) search.set("search", params.search);

  return apiRequest(
    `/api/v1/public/products${search.toString() ? `?${search.toString()}` : ""}`
  );
}

export function getPublicConfig() {
  return apiRequest("/api/v1/public/config");
}

export function getPublicMapsConfig() {
  return apiRequest("/api/v1/public/maps/config");
}

export function getPublicServiceAreas() {
  return apiRequest("/api/v1/public/service-areas");
}

export function getPublicCategories() {
  return apiRequest("/api/v1/public/categories");
}

export function getPublicAnnouncements() {
  return apiRequest("/api/v1/public/announcements");
}

export function searchPublicCatalog(query, limit = 8) {
  const search = new URLSearchParams();
  search.set("q", query);
  search.set("limit", String(limit));
  return apiRequest(`/api/v1/public/search?${search.toString()}`);
}

export function saveCookieConsent(payload) {
  return apiRequest("/api/v1/public/cookie-consents", {
    method: "POST",
    body: payload,
  });
}

export function searchGeocoding(query, limit = 5) {
  const search = new URLSearchParams();
  search.set("q", query);
  search.set("limit", String(limit));
  return apiRequest(`/api/v1/public/geocoding/search?${search.toString()}`);
}

export function createWaitlistEntry(payload) {
  return apiRequest("/api/v1/public/waitlist", {
    method: "POST",
    body: payload,
  });
}

export function getStoreProducts(params = {}, role) {
  const search = new URLSearchParams();
  if (params.storeId) {
    search.set("storeId", params.storeId);
  }

  return apiRequest(`/api/v1/products${search.toString() ? `?${search.toString()}` : ""}`, {
    role,
  });
}

export function getProductReservations(params = {}, role) {
  const search = new URLSearchParams();
  if (params.limit) search.set("limit", String(params.limit));
  return apiRequest(`/api/v1/products/reservations${search.toString() ? `?${search.toString()}` : ""}`, {
    role,
  });
}

export function reserveProduct(productId, payload, role = USER_ROLES.CUSTOMER) {
  return apiRequest(`/api/v1/products/${productId}/reservations`, {
    method: "POST",
    body: payload,
    role,
  });
}

export function getWalletSummary(role) {
  return apiRequest("/api/v1/wallet", { role });
}

export function getWalletTransactions({ limit = 20, offset = 0 } = {}, role) {
  const search = new URLSearchParams();
  search.set("limit", String(limit));
  search.set("offset", String(offset));
  return apiRequest(`/api/v1/wallet/transactions?${search.toString()}`, { role });
}

export function topupWallet(payload, role) {
  return apiRequest("/api/v1/wallet/topups", {
    method: "POST",
    body: payload,
    role,
  });
}

export function requestWalletWithdrawal(payload, role) {
  return apiRequest("/api/v1/wallet/withdrawal-requests", {
    method: "POST",
    body: payload,
    role,
  });
}

export function getWalletWithdrawalRequests(role) {
  return apiRequest("/api/v1/wallet/withdrawal-requests", { role });
}

export function getFavorites(role) {
  return apiRequest("/api/v1/engagement/favorites", { role });
}

export function createFavorite(payload, role) {
  return apiRequest("/api/v1/engagement/favorites", {
    method: "POST",
    body: payload,
    role,
  });
}

export function deleteFavorite(favoriteId, role) {
  return apiRequest(`/api/v1/engagement/favorites/${favoriteId}`, {
    method: "DELETE",
    role,
  });
}

export function getReviews(params = {}, role) {
  const search = new URLSearchParams();
  if (params.storeId) search.set("storeId", params.storeId);
  if (params.productId) search.set("productId", params.productId);
  if (params.deliveryPartnerId) search.set("deliveryPartnerId", params.deliveryPartnerId);
  return apiRequest(
    `/api/v1/engagement/reviews${search.toString() ? `?${search.toString()}` : ""}`,
    { role }
  );
}

export function createReview(payload, role) {
  const isFormData = typeof FormData !== "undefined" && payload instanceof FormData;
  return apiRequest("/api/v1/engagement/reviews", {
    method: "POST",
    body: payload,
    headers: isFormData ? {} : undefined,
    role,
  });
}

export function getOrders(params = {}, role) {
  const search = new URLSearchParams();
  if (params.storeId) {
    search.set("storeId", params.storeId);
  }
  if (params.status) {
    search.set("status", params.status);
  }
  if (params.scope) {
    search.set("scope", params.scope);
  }
  if (params.userId) {
    search.set("userId", params.userId);
  }
  if (params.page) {
    search.set("page", params.page);
  }
  if (params.limit) {
    search.set("limit", params.limit);
  }

  return apiRequest(`/api/v1/orders${search.toString() ? `?${search.toString()}` : ""}`, {
    role,
  });
}

export function createOrder(payload, role) {
  return apiRequest("/api/v1/orders", {
    method: "POST",
    body: payload,
    role,
  });
}

export function applyCoupon(payload, role) {
  return apiRequest("/api/v1/orders/apply-coupon", {
    method: "POST",
    body: payload,
    role,
  });
}

export function previewOrder(payload, role) {
  return apiRequest("/api/v1/orders/preview", {
    method: "POST",
    body: payload,
    role,
  });
}

export function createStore(payload, role) {
  return apiRequest("/api/v1/stores", {
    method: "POST",
    body: payload,
    role,
  });
}

export function getMyStores(role) {
  return apiRequest("/api/v1/stores/mine", { role });
}

export function createStoreProduct(payload, role) {
  return apiRequest("/api/v1/products", {
    method: "POST",
    body: payload,
    role,
  });
}

export function uploadProductImage(productId, file, role) {
  const body = new FormData();
  body.append("image", file);
  return apiRequest(`/api/v1/products/${productId}/image`, {
    method: "POST",
    body,
    role,
  });
}

export function updateStore(storeId, payload, role) {
  return apiRequest(`/api/v1/stores/${storeId}`, {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function uploadStoreLogo(storeId, file, role) {
  const body = new FormData();
  body.append("image", file);
  return apiRequest(`/api/v1/stores/${storeId}/logo`, {
    method: "POST",
    body,
    role,
  });
}

export function uploadStoreBanner(storeId, file, role) {
  const body = new FormData();
  body.append("image", file);
  return apiRequest(`/api/v1/stores/${storeId}/banner`, {
    method: "POST",
    body,
    role,
  });
}

export function getStoreMenuQr(storeId, role = USER_ROLES.STORE_OWNER) {
  return apiRequest(`/api/v1/stores/${storeId}/menu-qr`, { role });
}

export function getAdminStats(role) {
  return apiRequest("/api/v1/admin/stats", { role });
}

export function getAdminUsers(role) {
  return apiRequest("/api/v1/admin/users", { role });
}

export function getPendingStores(role) {
  return apiRequest("/api/v1/admin/stores/pending", { role });
}

export function getAdminAllStores(params = {}, role) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.search) qs.set("search", params.search);
  if (params.page) qs.set("page", String(params.page));
  return apiRequest(`/api/v1/admin/stores?${qs}`, { role });
}

export function getAdminStoreProducts(storeId, role) {
  return apiRequest(`/api/v1/admin/stores/${storeId}/products`, { role });
}

export function updateStoreApproval(storeId, payload, role) {
  return apiRequest(`/api/v1/admin/stores/${storeId}/onboarding`, {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function getAdminConfig(role = "admin") {
  return apiRequest("/api/v1/admin/config", { role });
}

export function getAdminReports(role = "admin") {
  return apiRequest("/api/v1/admin/reports/summary", { role });
}

export function patchAdminFeatureFlags(changes, role = "admin") {
  return apiRequest("/api/v1/admin/feature-flags", {
    method: "PATCH",
    body: { changes },
    role,
  });
}

export function patchAdminSettings(changes, role = "admin") {
  return apiRequest("/api/v1/admin/settings", {
    method: "PATCH",
    body: { changes },
    role,
  });
}

export function patchAdminFees(changes, role = "admin") {
  return apiRequest("/api/v1/admin/fees", {
    method: "PATCH",
    body: { changes },
    role,
  });
}

export function patchAdminTaxes(changes, role = "admin") {
  return apiRequest("/api/v1/admin/taxes", {
    method: "PATCH",
    body: { changes },
    role,
  });
}

export function getAdminLocalities(params = {}, role = "admin") {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.page) qs.set("page", String(params.page));
  return apiRequest(`/api/v1/admin/localities?${qs}`, { role });
}

export function createAdminLocality(data, role = "admin") {
  return apiRequest("/api/v1/admin/localities", {
    method: "POST",
    body: data,
    role,
  });
}

export function setAdminStoreVisibility(storeId, data, role = "admin") {
  return apiRequest(`/api/v1/admin/stores/${storeId}/visibility`, {
    method: "PATCH",
    body: data,
    role,
  });
}

export function updateStoreProduct(productId, payload, role) {
  return apiRequest(`/api/v1/products/${productId}`, {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function bulkUploadProducts(payload, role = USER_ROLES.STORE_OWNER) {
  return apiRequest("/api/v1/products/bulk-upload", {
    method: "POST",
    body: payload,
    role,
  });
}

export function deleteStoreProduct(productId, role) {
  return apiRequest(`/api/v1/products/${productId}`, {
    method: "DELETE",
    role,
  });
}

export function getThelaStatus() {
  return apiRequest("/api/v1/thela/status", { role: USER_ROLES.THELA_VENDOR });
}

export function getThelaStopRequests() {
  return apiRequest("/api/v1/thela/stop-requests", { role: USER_ROLES.THELA_VENDOR });
}

export function updateThelaBroadcast(payload) {
  return apiRequest("/api/v1/thela/broadcast", {
    method: "PATCH",
    body: payload,
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function getThelaItems() {
  return apiRequest("/api/v1/thela/items", { role: USER_ROLES.THELA_VENDOR });
}

export function createThelaItem(payload) {
  return apiRequest("/api/v1/thela/items", {
    method: "POST",
    body: payload,
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function updateThelaItem(itemId, payload) {
  return apiRequest(`/api/v1/thela/items/${itemId}`, {
    method: "PATCH",
    body: payload,
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function deleteThelaItem(itemId) {
  return apiRequest(`/api/v1/thela/items/${itemId}`, {
    method: "DELETE",
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function getThelaReservations() {
  return apiRequest("/api/v1/thela/reservations", { role: USER_ROLES.THELA_VENDOR });
}

export function lookupThelaOtp(otp) {
  return apiRequest("/api/v1/thela/reservations/lookup-otp", {
    method: "POST",
    body: { otp },
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function verifyThelaOtp(otp, reservationId = null) {
  return apiRequest("/api/v1/thela/reservations/verify-otp", {
    method: "POST",
    body: reservationId ? { otp, reservationId } : { otp },
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function getMyThelaReservations() {
  return apiRequest("/api/v1/thela/my-reservations", { role: USER_ROLES.CUSTOMER });
}

export function getNearbyThelas(lat, lon) {
  const params = new URLSearchParams();
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  }
  const qs = params.toString();
  return apiRequest(`/api/v1/public/thela/nearby${qs ? `?${qs}` : ""}`, { skipAuth: true });
}

export function createThelaReservationRazorpayOrder(itemId, quantity = 1) {
  return apiRequest(`/api/v1/thela/items/${itemId}/reserve/razorpay-order`, {
    method: "POST",
    body: { quantity },
    role: USER_ROLES.CUSTOMER,
  });
}

export function reserveThelaItem(itemId, payload) {
  return apiRequest(`/api/v1/thela/items/${itemId}/reserve`, {
    method: "POST",
    body: payload,
    role: USER_ROLES.CUSTOMER,
  });
}

export function updateThelaSpecials(specials) {
  return apiRequest("/api/v1/thela/specials", {
    method: "PATCH",
    body: { specials },
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function getFollowingThelas() {
  return apiRequest("/api/v1/thela/following", { role: USER_ROLES.CUSTOMER });
}

export function followThela(thelaUserId) {
  return apiRequest(`/api/v1/thela/${thelaUserId}/follow`, {
    method: "POST",
    role: USER_ROLES.CUSTOMER,
  });
}

export function unfollowThela(thelaUserId) {
  return apiRequest(`/api/v1/thela/${thelaUserId}/follow`, {
    method: "DELETE",
    role: USER_ROLES.CUSTOMER,
  });
}

export function requestThelaStop(thelaUserId, coords) {
  return apiRequest(`/api/v1/thela/${thelaUserId}/stop-requests`, {
    method: "POST",
    body: coords,
    role: USER_ROLES.CUSTOMER,
  });
}

export function getThelaMessagesForCustomer(thelaUserId) {
  return apiRequest(`/api/v1/thela/${thelaUserId}/messages`, { role: USER_ROLES.CUSTOMER });
}

export function sendThelaMessageForCustomer(thelaUserId, payload) {
  return apiRequest(`/api/v1/thela/${thelaUserId}/messages`, {
    method: "POST",
    body: payload,
    role: USER_ROLES.CUSTOMER,
  });
}

export function getThelaThreadsForVendor() {
  return apiRequest("/api/v1/thela/messages", { role: USER_ROLES.THELA_VENDOR });
}

export function getThelaMessagesForVendor(customerUserId) {
  return apiRequest(`/api/v1/thela/messages/${customerUserId}`, { role: USER_ROLES.THELA_VENDOR });
}

export function sendThelaMessageForVendor(customerUserId, payload) {
  return apiRequest(`/api/v1/thela/messages/${customerUserId}`, {
    method: "POST",
    body: payload,
    role: USER_ROLES.THELA_VENDOR,
  });
}

export function sendAssistantChat(payload, role) {
  const cleanedContext = payload?.context
    ? Object.fromEntries(
        Object.entries(payload.context).filter(
          ([, value]) =>
            (typeof value === "string" && value.trim().length > 0) ||
            typeof value === "number" ||
            typeof value === "boolean"
        )
      )
    : undefined;

  return apiRequest("/api/v1/ai/chat", {
    method: "POST",
    body: {
      ...payload,
      ...(cleanedContext && Object.keys(cleanedContext).length > 0
        ? { context: cleanedContext }
        : {}),
    },
    role,
  });
}

export function updateOrderStatus(orderId, payload, role) {
  return apiRequest(`/api/v1/orders/${orderId}/status`, {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function getOrderDetails(orderId, role) {
  return apiRequest(`/api/v1/orders/${orderId}`, { role });
}

export function addOrderComment(orderId, payload, role) {
  return apiRequest(`/api/v1/orders/${orderId}/comments`, {
    method: "POST",
    body: payload,
    role,
  });
}

export function uploadOrderProof(orderId, formData, role) {
  return apiRequest(`/api/v1/orders/${orderId}/proofs`, {
    method: "POST",
    body: formData,
    role,
  });
}

export function getWishlist(role = USER_ROLES.CUSTOMER) {
  return apiRequest("/api/v1/wishlist", { role });
}

export function saveWishlistProduct(productId, role = USER_ROLES.CUSTOMER) {
  return apiRequest(`/api/v1/wishlist/${productId}`, {
    method: "POST",
    role,
  });
}

export function deleteWishlistProduct(productId, role = USER_ROLES.CUSTOMER) {
  return apiRequest(`/api/v1/wishlist/${productId}`, {
    method: "DELETE",
    role,
  });
}

export function reorderOrder(orderId, role = USER_ROLES.CUSTOMER) {
  return apiRequest(`/api/v1/orders/${orderId}/reorder`, {
    method: "POST",
    role,
  });
}

export function getActiveSessions(role) {
  return apiRequest("/api/v1/profile/sessions", { role });
}

export function deleteActiveSession(sessionId, role) {
  return apiRequest(`/api/v1/profile/sessions/${sessionId}`, {
    method: "DELETE",
    role,
  });
}

export function getCustomerSpendingAnalytics(role = USER_ROLES.CUSTOMER) {
  return apiRequest("/api/v1/profile/spending-analytics", { role });
}

export function getStoreAnalytics(storeId, role = USER_ROLES.STORE_OWNER) {
  return apiRequest(`/api/v1/stores/${storeId}/analytics`, { role });
}

export function getFlashDeals() {
  return apiRequest("/api/v1/public/flash-deals");
}

export function lookupBarcodeProducts(code) {
  return apiRequest(`/api/v1/public/barcode/${encodeURIComponent(code)}`);
}

export function getNeighborhoodActivity(locality) {
  const search = new URLSearchParams();
  if (locality) search.set("locality", locality);
  return apiRequest(`/api/v1/public/neighborhood/activity${search.toString() ? `?${search.toString()}` : ""}`);
}

export function getBlipScore(locality) {
  const search = new URLSearchParams();
  if (locality) search.set("locality", locality);
  return apiRequest(`/api/v1/public/neighborhood/blipscore${search.toString() ? `?${search.toString()}` : ""}`);
}

export function getStoreEvents(locality) {
  const search = new URLSearchParams();
  if (locality) search.set("locality", locality);
  return apiRequest(`/api/v1/public/store-events${search.toString() ? `?${search.toString()}` : ""}`);
}

export function getGroupBuys() {
  return apiRequest("/api/v1/public/group-buys");
}

export function getCommunityDonationSummary() {
  return apiRequest("/api/v1/public/donations/summary");
}

export function getAdminCoupons(role = USER_ROLES.ADMIN) {
  return apiRequest("/api/v1/admin/coupons", { role });
}

export function createAdminCoupon(payload, role = USER_ROLES.ADMIN) {
  return apiRequest("/api/v1/admin/coupons", {
    method: "POST",
    body: payload,
    role,
  });
}

export function createRazorpayOrder(payload, role) {
  return apiRequest("/api/v1/payments/razorpay/create-order", {
    method: "POST",
    body: payload,
    role,
  });
}

export function createRazorpayPaymentLink(payload, role = USER_ROLES.CUSTOMER) {
  return apiRequest("/api/v1/payments/razorpay/create-payment-link", {
    method: "POST",
    body: payload,
    role,
  });
}

export function verifyStoreOrderPayment(payload, role = USER_ROLES.CUSTOMER) {
  return apiRequest("/api/v1/payments/razorpay/verify-store-order", {
    method: "POST",
    body: payload,
    role,
  });
}

export function getStorePayoutSetup(storeId, role = USER_ROLES.STORE_OWNER) {
  return apiRequest(`/api/v1/stores/${storeId}/payout-setup`, { role });
}

export function updateStorePayoutSetup(storeId, payload, role = USER_ROLES.STORE_OWNER) {
  return apiRequest(`/api/v1/stores/${storeId}/payout-setup`, {
    method: "PATCH",
    body: payload,
    role,
  });
}

export function verifyStoreOnboarding(payload, role = USER_ROLES.STORE_OWNER) {
  return apiRequest("/api/v1/payments/razorpay/verify-onboarding", {
    method: "POST",
    body: payload,
    role,
  });
}

export function acceptTnc(payload) {
  return apiRequest("/api/v1/public/auth/tnc/accept", {
    method: "POST",
    body: payload,
  });
}

export function createReturnRequest(orderId, payload, role = "customer") {
  return apiRequest(`/api/v1/orders/${orderId}/return-request`, {
    method: "POST",
    body: payload,
    role,
  });
}

export function getReturnRequest(orderId, role = "customer") {
  return apiRequest(`/api/v1/orders/${orderId}/return-request`, { role });
}

export function getDisputes(role) {
  return apiRequest("/api/v1/disputes", { role });
}

export function getDisputeDetails(disputeId, role) {
  return apiRequest(`/api/v1/disputes/${disputeId}`, { role });
}

export function createDispute(payload, role) {
  return apiRequest("/api/v1/disputes", {
    method: "POST",
    body: payload,
    role,
  });
}

export function addDisputeMessage(disputeId, payload, role) {
  return apiRequest(`/api/v1/disputes/${disputeId}/messages`, {
    method: "POST",
    body: payload,
    role,
  });
}

export function resolveDispute(disputeId, payload, role) {
  return apiRequest(`/api/v1/disputes/${disputeId}/resolve`, {
    method: "POST",
    body: payload,
    role,
  });
}

export function getSupportTickets(role) {
  return apiRequest("/api/v1/support/tickets", { role });
}

export function getNotifications(role) {
  return apiRequest("/api/v1/notifications", { role });
}

export function markNotificationsRead(role) {
  return apiRequest("/api/v1/notifications/read-all", {
    method: "PATCH",
    role,
  });
}

export function getCommunityPosts(params = {}) {
  const search = new URLSearchParams();
  if (params.page) search.set("page", params.page);
  if (params.limit) search.set("limit", params.limit);
  if (params.tag) search.set("tag", params.tag);
  return apiRequest(`/api/v1/public/community/posts${search.toString() ? `?${search.toString()}` : ""}`);
}

export function getCommunityPost(postId) {
  return apiRequest(`/api/v1/public/community/posts/${postId}`);
}

export function likeCommunityPost(postId) {
  return apiRequest(`/api/v1/public/community/posts/${postId}/like`, { method: "POST" });
}

export function createCommunityPost(payload) {
  return apiRequest("/api/v1/public/community/posts", {
    method: "POST",
    body: payload,
  });
}

export function createSupportTicket(payload, role) {
  return apiRequest("/api/v1/support/tickets", {
    method: "POST",
    body: payload,
    role,
  });
}

export function analyzeProductImage(imageBase64, mimeType = "image/jpeg") {
  return apiRequest("/api/v1/vision/analyze-image", {
    method: "POST",
    body: { imageBase64, mimeType },
    role: "store_owner",
  });
}

export function voiceToProduct(text, language = "en") {
  return apiRequest("/api/v1/vision/voice-to-product", {
    method: "POST",
    body: { text, language },
    role: "store_owner",
  });
}
