import { env } from "@/lib/env";
import { STORAGE_KEYS, USER_ROLES, normalizeRole } from "@/lib/app-config";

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
  const separator = path.includes("?") ? "&" : "?";
  const pathWithRole = `${path}${path.includes("devRole=") ? "" : `${separator}devRole=${encodeURIComponent(requestRole)}`}`;

  const response = await fetch(`${env.apiUrl}${pathWithRole}`, {
    method,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...buildDevAuthHeaders(requestRole),
      ...headers,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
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

export function updateOrderStatus(orderId, payload, role) {
  return apiRequest(`/api/v1/orders/${orderId}/status`, {
    method: "PATCH",
    body: payload,
    role,
  });
}
