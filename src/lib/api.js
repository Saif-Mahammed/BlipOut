import { env } from "@/lib/env";
import { STORAGE_KEYS, USER_ROLES, normalizeRole } from "@/lib/app-config";

export function isLocalApiUrl() {
  return /localhost|127\.0\.0\.1/i.test(env.apiUrl);
}

function readSnapshot() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SNAPSHOT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function buildDevAuthHeaders(roleOverride) {
  const snapshot = readSnapshot();
  const role =
    roleOverride ||
    normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)) ||
    USER_ROLES.CUSTOMER;
  const demoIdentityByRole = {
    [USER_ROLES.CUSTOMER]: {
      userId: "local-customer",
      email: "customer@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "Saif Mohammed",
    },
    [USER_ROLES.STORE_OWNER]: {
      userId: "local-store_owner",
      email: "owner@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "Fresh Basket Owner",
    },
    [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: {
      userId: "local-delivery_partner",
      email: "partner@blipout.local",
      name: snapshot?.fullName || snapshot?.name || "BlipOut Rider",
    },
  };
  const demoIdentity = demoIdentityByRole[role] || demoIdentityByRole[USER_ROLES.CUSTOMER];

  return {
    "x-dev-user-id": demoIdentity.userId,
    "x-dev-email":
      snapshot?.primaryEmailAddress?.emailAddress ||
      snapshot?.email ||
      demoIdentity.email,
    "x-dev-name": demoIdentity.name,
    "x-dev-role": role,
  };
}

export async function apiRequest(path, { method = "GET", headers = {}, body, role } = {}) {
  const requestRole =
    role ||
    normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE)) ||
    USER_ROLES.CUSTOMER;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const useDevBypass = isLocalApiUrl();
  const separator = path.includes("?") ? "&" : "?";
  const pathWithRole = useDevBypass
    ? `${path}${path.includes("devRole=") ? "" : `${separator}devRole=${encodeURIComponent(requestRole)}`}`
    : path;

  const response = await fetch(`${env.apiUrl}${pathWithRole}`, {
    method,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(useDevBypass ? buildDevAuthHeaders(requestRole) : {}),
      ...headers,
      ...(!isFormData && body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed with status ${response.status}`);
  }

  return response.json();
}

export function getBackendHealth() {
  return apiRequest("/api/health");
}

export function getSessionProfile(role) {
  return apiRequest("/api/v1/profile/me", { role });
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

export function getPublicStores() {
  return apiRequest("/api/v1/public/stores");
}

export function getPublicProducts(params = {}) {
  const search = new URLSearchParams();
  if (params.storeId) {
    search.set("storeId", params.storeId);
  }
  if (params.categoryId) {
    search.set("categoryId", params.categoryId);
  }

  return apiRequest(
    `/api/v1/public/products${search.toString() ? `?${search.toString()}` : ""}`
  );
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

export function getWalletSummary(role) {
  return apiRequest("/api/v1/wallet", { role });
}

export function topupWallet(payload, role) {
  return apiRequest("/api/v1/wallet/topups", {
    method: "POST",
    body: payload,
    role,
  });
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
  return apiRequest("/api/v1/engagement/reviews", {
    method: "POST",
    body: payload,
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

export function createStoreProduct(payload, role) {
  return apiRequest("/api/v1/products", {
    method: "POST",
    body: payload,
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

export function updateStoreProduct(productId, payload, role) {
  return apiRequest(`/api/v1/products/${productId}`, {
    method: "PATCH",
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
