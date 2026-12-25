import axios from "axios";
import { env } from "@/lib/env";

const configuredApiBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL;
const configuredApiIsLocal = /(?:localhost|127\.0\.0\.1|\[::1\])/i.test(String(configuredApiBase || ""));
const safeConfiguredApiBase = import.meta.env.PROD && configuredApiIsLocal ? "" : configuredApiBase;
export const API_BASE = (safeConfiguredApiBase || env.apiUrl || "https://api.blipout.tech").replace(/\/$/, "");
export const TOKEN_KEY = "blipout_token";

export function reportFrontendError({ message, stack = "", source = "frontend", severity = "high" }) {
  const body = JSON.stringify({ message: String(message || "Frontend error").slice(0, 800),
    stack: String(stack || "").slice(0, 4000), source, severity,
    route: typeof window !== "undefined" ? window.location.pathname : "" });
  const url = `${API_BASE}/api/v1/public/error-report`;
  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon
      && navigator.sendBeacon(url, new Blob([body], { type: "application/json" }))) return;
  } catch { /* Fall back to keepalive fetch. */ }
  if (typeof fetch === "function") fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

const http = axios.create({ baseURL: API_BASE, timeout: 20000 });
http.interceptors.request.use((cfg) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

const data = (p) => p.then((r) => r.data?.data ?? r.data);
const idempotencyKey = () => globalThis.crypto?.randomUUID?.() || `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const withIdempotency = (key) => ({ headers: { "Idempotency-Key": key } });
const localCheckoutKeys = new Map();
const normalizeProfile = (profile = {}) => ({ ...profile, id: profile.id || profile.userId, role: profile.default_role || profile.role || "customer" });
const fileBody = (file, field = "image") => {
  const body = new FormData();
  body.append(field, file);
  return body;
};
const list = (value, key) => Array.isArray(value) ? value : Array.isArray(value?.[key]) ? value[key] : Array.isArray(value?.data) ? value.data : [];
const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ""));
const productInput = (body = {}) => {
  const rawStock = body.stockQty ?? body.stock_qty ?? body.stock;
  const stockQty = rawStock !== undefined
    ? Number(rawStock)
    : body.in_stock !== undefined
      ? (body.in_stock ? 1 : 0)
      : undefined;
  const rawComparePrice = body.comparePrice ?? body.mrp;
  return {
    ...body,
    storeId: body.storeId || body.store_id,
    ...(stockQty !== undefined && { stockQty }),
    imageUrl: String(body.imageUrl || body.image_url || "").trim() || undefined,
    comparePrice: rawComparePrice == null || rawComparePrice === "" ? undefined : Number(rawComparePrice),
    unit: String(body.unit || "").trim() || "unit",
    isActive: body.isActive ?? body.is_active,
  };
};
const storeInput = (body = {}) => {
  const { is_open: isOpen, delivery_enabled: deliveryEnabled, pickup_enabled: pickupEnabled, lat, lng, location_updated_at: locationUpdatedAt, specials_updated_at: specialsUpdatedAt, ...rest } = body;
  return {
    ...rest,
    ...(isOpen !== undefined && { visibilityActive: isOpen, isOpen }),
    ...(deliveryEnabled !== undefined && { selfDeliveryEnabled: deliveryEnabled, deliveryEnabled }),
    ...(pickupEnabled !== undefined && { pickupEnabled }),
    ...(lat !== undefined && { latitude: Number(lat) }),
    ...(lng !== undefined && { longitude: Number(lng) }),
    ...(locationUpdatedAt !== undefined && { locationUpdatedAt }),
    ...(specialsUpdatedAt !== undefined && { specialsUpdatedAt }),
    ...(Array.isArray(body.specials) && { specials: body.specials.map((item) => ({ ...item, price: item.price == null ? undefined : Number(item.price) })) }),
  };
};

function checkoutKeyFor(groups) {
  const canonical = JSON.stringify(groups || []);
  if (!localCheckoutKeys.has(canonical)) localCheckoutKeys.set(canonical, idempotencyKey());
  return localCheckoutKeys.get(canonical);
}

export const errorMessage = (e) => {
  if (e?.code === "ECONNABORTED") return "Request timed out. Please check your connection and try again.";
  if (!e?.response) return "Network error — please check your internet connection and try again.";
  const d = e.response.data || {};
  return d.error?.message || d.message || d.error || (typeof d.detail === "string" ? d.detail : null) || `Request failed (${e.response.status})`;
};

export const asList = (d, ...keys) => {
  if (Array.isArray(d)) return d;
  for (const k of [...keys, "items", "results", "data"]) if (Array.isArray(d?.[k])) return d[k];
  return [];
};

export const api = {
  msg91WidgetConfig: () => data(http.get("/api/v1/public/auth/widget-config")),
  pushVapidKey: () => data(http.get("/api/v1/public/push/vapid-key")),
  subscribePush: (subscription) => data(http.post("/api/v1/push/subscribe", { subscription })),
  verifyWidgetOtp: async (accessToken) => {
    const result = await data(http.post("/api/v1/auth/verify-widget-otp", { accessToken }));
    return { ...result, user: normalizeProfile(result.user || result.profile) };
  },
  loginWithEmail: async (email, password) => {
    const result = await data(http.post("/api/v1/auth/login", { email, password }));
    return { ...result, user: normalizeProfile(result.user || result.profile) };
  },
  passwordStatus: () => data(http.get("/api/v1/profile/password-status")),
  savePassword: (body) => data(http.post("/api/v1/profile/password", body)),
  authWidgetConfig: () => data(http.get("/api/v1/public/auth/widget-config")),
  resetPasswordSms: (body) => data(http.post("/api/v1/profile/reset-password-sms", body)),
  forgotPassword: (body) => data(http.post("/api/v1/auth/forgot-password", body)),
  resetPassword: (body) => data(http.post("/api/v1/auth/reset-password", body)),
  acceptTnc: (body, token) => data(http.post("/api/v1/auth/tnc/accept", body, token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined)),
  setProfileRole: (role) => data(http.post("/api/v1/profile/role", { role })),
  updateProfile: async (body = {}) => {
    const { name, ...profile } = body;
    const result = await data(http.patch("/api/v1/profile/me", {
      ...profile,
      ...(name !== undefined ? { fullName: name } : {}),
    }));
    if (result?.token) {
      localStorage.setItem(TOKEN_KEY, result.token);
    }
    return result;
  },
  deleteAccount: (body = {}) => data(http.post("/api/v1/support/account-deletion", body)),
  session: async () => {
    const result = await data(http.get("/api/v1/profile/bootstrap"));
    const profile = result.profile || result.user || result;
    const store = result.stores?.[0];
    return { ...result, user: normalizeProfile({
      ...profile,
      store_id: profile.store_id || store?.id,
      store: profile.store || store,
    }) };
  },
  stores: async (params) => {
    const [result, thelaResult] = await Promise.all([
      data(http.get("/api/v1/public/stores", { params: { ...params, lon: params?.lon ?? params?.lng } })),
      data(http.get("/api/v1/public/thela/nearby", { params: { lat: params?.lat, lon: params?.lon ?? params?.lng } })),
    ]);
    const publicRows = Array.isArray(result) ? result : result?.data || result?.stores || [];
    const thelaRows = Array.isArray(thelaResult) ? thelaResult : thelaResult?.data || thelaResult?.stores || [];
    const publicStores = publicRows
      .filter((store) => String(store.vendor_type || store.vendorType || "").toLowerCase() !== "thela")
      .map((store) => ({ ...store, name: store.name || store.business_name }));
    const thelaStores = thelaRows.map((store) => ({ ...store, name: store.name || store.business_name }));
    const stores = [...publicStores, ...thelaStores];
    return stores ? { ...result, stores, data: stores } : result;
  },
  store: async (id) => {
    const result = await data(http.get("/api/v1/stores/mine"));
    const stores = Array.isArray(result) ? result : result.stores || result.data || [];
    const store = stores.find((item) => String(item.id) === String(id)) || null;
    return { store: store && { ...store, name: store.name || store.business_name } };
  },
  products: (params) => data(http.get("/api/v1/public/products", { params })),
  storeProducts: (storeId) => data(http.get("/api/v1/products", { params: { storeId } })),
  getCart: () => data(http.get("/api/v1/cart")),
  saveCart: (body) => data(http.put("/api/v1/cart", { items: (body.items || []).map((item) => ({
    productId: item.productId || item.product_id,
    storeId: item.storeId || item.store_id,
    quantity: item.quantity,
    unitPrice: item.unitPrice ?? item.price,
  })) })),
  previewOrder: (body) => data(http.post("/api/v1/orders/preview", body)),
  createRazorpayOrder: async (body) => {
    const key = checkoutKeyFor(body.groups);
    const order = await data(http.post("/api/v1/payments/razorpay/create-order", body, withIdempotency(key)));
    return { ...order, id: order.id || order.orderId, key: order.key || order.keyId, checkoutSessionId: order.checkoutSessionId };
  },
  verifyRazorpay: async (body) => {
    const result = await data(http.post("/api/v1/payments/razorpay/verify", body));
    if (body.groups) localCheckoutKeys.delete(JSON.stringify(body.groups));
    return result.order ? result : { ...result, order: result.orders?.[0] || null };
  },
  verifyStorePayment: (body) => data(http.post("/api/v1/payments/razorpay/verify-store-order", {
    razorpay_order_id: body.razorpay_order_id,
    razorpay_payment_id: body.razorpay_payment_id,
    razorpay_signature: body.razorpay_signature,
    storeId: body.storeId,
  })),
  createStore: (body) => data(http.post("/api/v1/stores", body)),
  submitStoreKyc: (id, body) => data(http.post(`/api/v1/stores/${id}/kyc`, body)),
  createStoreInquiry: (id, body) => data(http.post(`/api/v1/stores/${id}/inquiries`, body, { timeout: 20000 })),
  myStoreInquiries: (id) => data(http.get(`/api/v1/stores/${id}/my-inquiries`)),
  storeInquiries: (id) => data(http.get(`/api/v1/stores/${id}/inquiries`)),
  replyStoreInquiry: (id, inquiryId, reply) => data(http.post(`/api/v1/stores/${id}/inquiries/${inquiryId}/reply`, { reply })),
  createProDiscoverySubscription: async (id) => {
    const order = await data(http.post(`/api/v1/stores/${id}/subscription`, {}));
    return { ...order, id: order.orderId, key: order.keyId };
  },
  verifyProDiscoverySubscription: (id, body) => data(http.post(`/api/v1/stores/${id}/subscription`, body)),
  createOrder: async (body) => {
    if (!body.groups) {
      try {
        return await data(http.post("/api/v1/orders", body));
      } catch (error) {
        const paidGatewayOrder = body.gatewayOrderId && body.gatewayPaymentId && body.gatewaySignature;
        if (!paidGatewayOrder || (error.response && error.response.status < 500)) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, 800));
        return data(http.post("/api/v1/orders", body));
      }
    }
    const result = await data(http.post("/api/v1/orders/checkout", body, withIdempotency(checkoutKeyFor(body.groups))));
    localCheckoutKeys.delete(JSON.stringify(body.groups));
    return result;
  },
  orders: () => data(http.get("/api/v1/orders")),
  walletTransactions: (params) => data(http.get("/api/v1/wallet/transactions", { params })),
  requestWithdrawal: (body) => data(http.post("/api/v1/wallet/withdrawal-requests", body)),
  myWithdrawals: () => data(http.get("/api/v1/wallet/withdrawal-requests")),
  supportTickets: () => data(http.get("/api/v1/support/tickets")),
  createSupportTicket: (body) => data(http.post("/api/v1/support/tickets", body)),
  supportTicketMessages: (id) => data(http.get(`/api/v1/support/tickets/${encodeURIComponent(id)}/messages`)),
  replySupportTicket: (id, message) => data(http.post(`/api/v1/support/tickets/${encodeURIComponent(id)}/messages`, { message })),
  myDisputes: () => data(http.get("/api/v1/disputes")),
  disputeDetails: (id) => data(http.get(`/api/v1/disputes/${encodeURIComponent(id)}`)),
  replyDispute: (id, message) => data(http.post(`/api/v1/disputes/${encodeURIComponent(id)}/messages`, { message })),
  disputeAiQuestions: (body) => data(http.post("/api/v1/disputes/ai-questions", body)),
  disputeAiCallTurn: (id, userReply) => data(http.post(`/api/v1/disputes/${encodeURIComponent(id)}/ai-call`, { userReply })),
  disputeAiTts: (text, voice = "coral", lang = "") => http.post("/api/v1/disputes/ai-tts", { text, voice, lang }, { responseType: "blob", timeout: 25000 }).then((r) => r.data),
  uploadDisputeEvidence: (files) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    return data(http.post("/api/v1/disputes/evidence", fd, { timeout: 30000 }));
  },
  aiTts: (text, voice = "coral", lang = "") => http.post("/api/v1/ai/tts", { text, voice, lang }, { responseType: "blob", timeout: 25000 }).then((r) => r.data),
  sellerResolveDispute: (id, body) => data(http.post(`/api/v1/disputes/${encodeURIComponent(id)}/seller-resolve`, body)),
  order: (id) => data(http.get(`/api/v1/orders/${id}`)),
  returnRequest: (id) => data(http.get(`/api/v1/orders/${id}/return-request`)),
  createReturnRequest: (id, body) => data(http.post(`/api/v1/orders/${id}/return-request`, body)),
  orderInvoice: (id) => http.get(`/api/v1/orders/${id}/invoice`, { responseType: "blob" }).then((r) => r.data),
  rateOrder: (id, body) => data(http.post("/api/v1/engagement/reviews", { ...body, orderId: id })),
  wallet: () => data(http.get("/api/v1/wallet")),
  topupWallet: async (body) => {
    const order = await data(http.post("/api/v1/payments/razorpay/create-order", body));
    return { ...order, id: order.id || order.orderId, key: order.key || order.keyId };
  },
  createDispute: (body) => data(http.post("/api/v1/disputes", {
    orderId: body.orderId || body.order_id,
    disputeType: body.disputeType || body.reason || "order_issue",
    description: [body.description, body.refund_requested ? "Refund requested." : ""].filter(Boolean).join("\n"),
    ...(body.aiQuestions ? { aiQuestions: body.aiQuestions } : {}),
    ...(body.affectedItems?.length ? { affectedItems: body.affectedItems } : {}),
    ...(body.evidence?.length ? { evidence: body.evidence } : {}),
  })),
  updateStore: (id, body) => data(http.patch(`/api/v1/stores/${id}`, storeInput(body))),
  thelaStatus: () => data(http.get("/api/v1/thela/status")),
  createThelaLivePassRazorpayOrder: () => data(http.post("/api/v1/thela/live-pass/razorpay-order")),
  activateThelaLivePass: (body) => data(http.post("/api/v1/thela/live-pass", body)),
  updateThelaBroadcast: (body) => data(http.patch("/api/v1/thela/broadcast", body)),
  thelaItems: () => data(http.get("/api/v1/thela/items")),
  createThelaItem: (body) => data(http.post("/api/v1/thela/items", body)),
  updateThelaItem: (id, body) => data(http.patch(`/api/v1/thela/items/${id}`, body)),
  deleteThelaItem: (id) => data(http.delete(`/api/v1/thela/items/${id}`)),
  thelaReservations: () => data(http.get("/api/v1/thela/reservations")),
  thelaStopRequests: () => data(http.get("/api/v1/thela/stop-requests")),
  acknowledgeThelaStopRequest: (id, status = "acknowledged") => data(http.patch(`/api/v1/thela/stop-requests/${encodeURIComponent(id)}`, { status })),
  lookupThelaOtp: (otp) => data(http.post("/api/v1/thela/reservations/lookup-otp", { otp })),
  verifyThelaOtp: (otp, reservationId) => data(http.post("/api/v1/thela/reservations/verify-otp", reservationId ? { otp, reservationId } : { otp })),
  myThelaReservations: () => data(http.get("/api/v1/thela/my-reservations")),
  createThelaReservationRazorpayOrder: (itemId, quantity = 1) => data(http.post(`/api/v1/thela/items/${encodeURIComponent(itemId)}/reserve/razorpay-order`, { quantity })),
  reserveThelaItem: (itemId, body) => data(http.post(`/api/v1/thela/items/${encodeURIComponent(itemId)}/reserve`, body)),
  analyzeProductImage: (imageBase64, mimeType) => data(http.post("/api/v1/vision/analyze-image", { imageBase64, mimeType })),
  followThela: (userId, body = {}) => data(http.post(`/api/v1/thela/${encodeURIComponent(userId)}/follow`, body)),
  unfollowThela: (userId) => data(http.delete(`/api/v1/thela/${encodeURIComponent(userId)}/follow`)),
  followingThelas: () => data(http.get("/api/v1/thela/following")),
  requestThelaStop: (userId, body) => data(http.post(`/api/v1/thela/${encodeURIComponent(userId)}/stop-requests`, body)),
  getThelaInbox: () => data(http.get("/api/v1/thela/messages")),
  getThelaMessagesForVendor: (customerUserId) => data(http.get(`/api/v1/thela/messages/${encodeURIComponent(customerUserId)}`)),
  sendThelaMessageForVendor: (customerUserId, payload) => data(http.post(`/api/v1/thela/messages/${encodeURIComponent(customerUserId)}`, payload)),
  getThelaMessagesForCustomer: (thelaUserId) => data(http.get(`/api/v1/thela/${encodeURIComponent(thelaUserId)}/messages`)),
  sendThelaMessageForCustomer: (thelaUserId, payload) => data(http.post(`/api/v1/thela/${encodeURIComponent(thelaUserId)}/messages`, payload)),
  getStoreContactAccess: (storeId) => data(http.get(`/api/v1/stores/${encodeURIComponent(storeId)}/contact-access`)),
  getStoreChatInbox: (storeId) => data(http.get(`/api/v1/stores/${encodeURIComponent(storeId)}/owner-messages`)),
  getStoreChatForOwner: (storeId, customerUserId) => data(http.get(`/api/v1/stores/${encodeURIComponent(storeId)}/owner-messages/${encodeURIComponent(customerUserId)}`)),
  sendStoreChatForOwner: (storeId, customerUserId, payload) => data(http.post(`/api/v1/stores/${encodeURIComponent(storeId)}/owner-messages/${encodeURIComponent(customerUserId)}`, payload)),
  getStoreChatForCustomer: (storeId) => data(http.get(`/api/v1/stores/${encodeURIComponent(storeId)}/messages`)),
  sendStoreChatForCustomer: (storeId, payload) => data(http.post(`/api/v1/stores/${encodeURIComponent(storeId)}/messages`, payload)),
  iceServers: () => data(http.get("/api/v1/ice-servers")),
  incomingCalls: () => data(http.get("/api/v1/profile/incoming-calls")),
  callAccess: () => data(http.get("/api/v1/calls/access")),
  getCallDirectory: () => data(http.get("/api/v1/calls/directory")),
  getStoreCallEligibility: (storeId) => data(http.get(`/api/v1/calls/store-eligibility/${encodeURIComponent(storeId)}`)),
  myCallInfo: () => data(http.get("/api/v1/calls/me")),
  rotateCallNumber: () => data(http.post("/api/v1/calls/rotate-number", {})),
  createCallPassOrder: () => data(http.post("/api/v1/calls/pass/order", {})),
  verifyCallPass: (body) => data(http.post("/api/v1/calls/pass/verify", body)),
  lookupCallNumber: (num, coords) => data(http.get(`/api/v1/calls/lookup/${encodeURIComponent(num)}`, {
    params: coords?.lat != null && coords?.lon != null ? { lat: coords.lat, lon: coords.lon } : undefined,
  })),
  dialCall: (body) => data(http.post("/api/v1/calls/dial", body)),
  moderateCall: (callId, body) => data(http.post(`/api/v1/calls/${callId}/moderate`, body)),
  adminCallStats: () => data(http.get("/api/v1/calls/admin/stats")),
  askStoreViaAria: (body) => data(http.post("/api/v1/calls/inquiries", body)),
  myAriaInquiries: () => data(http.get("/api/v1/calls/inquiries/mine")),
  storeAriaInquiries: () => data(http.get("/api/v1/calls/inquiries/store")),
  replyAriaInquiry: (id, body) => data(http.post(`/api/v1/calls/inquiries/${id}/reply`, body)),
  uploadChatPhoto: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return data(http.post("/api/v1/calls/chat-photo", fd, { headers: { "Content-Type": "multipart/form-data" } }));
  },
  incomingDirectCalls: () => data(http.get("/api/v1/calls/incoming")),
  getCallSignals: (callId) => data(http.get(`/api/v1/calls/${encodeURIComponent(callId)}/signals`)),
  sendCallSignal: (callId, body) => data(http.post(`/api/v1/calls/${encodeURIComponent(callId)}/signal`, body)),
  storeOrders: (storeId) => data(http.get("/api/v1/orders", { params: { storeId } })),
  updateOrderStatus: (id, status) => data(http.patch(`/api/v1/orders/${id}/status`, { status })),
  verifyDeliveryOtp: (id, otp) => data(http.post(`/api/v1/orders/${id}/verify-delivery-otp`, { otp })),
  uploadProof: (id, file) => data(http.post(`/api/v1/orders/${id}/proofs`, fileBody(file, "file"))),
  uploadProductImage: (id, file) => data(http.post(`/api/v1/products/${id}/image`, fileBody(file))),
  createProduct: (body) => data(http.post("/api/v1/products", productInput(body))),
  updateProduct: (id, body) => data(http.patch(`/api/v1/products/${id}`, productInput(body))),
  deleteProduct: (id) => data(http.delete(`/api/v1/products/${id}`)),
  settlements: (storeId) => data(http.get(`/api/v1/stores/${storeId}/payout-setup`)),
  saveStorePayoutSetup: (storeId, body) => data(http.patch(`/api/v1/stores/${storeId}/payout-setup`, body)),
  storeProductTier: (storeId) => data(http.get(`/api/v1/stores/${storeId}/product-tier`)),
  createProductTierOrder: (body) => data(http.post("/api/v1/payments/razorpay/product-tier-order", body)),
  verifyProductTierOrder: (body) => data(http.post("/api/v1/payments/razorpay/product-tier-verify", body)),
  storeDeliveryPartners: (storeId) => data(http.get(`/api/v1/stores/${storeId}/delivery-partners`)),
  createStoreDeliveryPartner: (storeId, body) => data(http.post(`/api/v1/stores/${storeId}/delivery-partners`, body)),
  updateStoreDeliveryPartner: (storeId, partnerId, body) => data(http.patch(`/api/v1/stores/${storeId}/delivery-partners/${partnerId}`, body)),
  assignOrderPartner: (orderId, partnerId) => data(http.post(`/api/v1/orders/${orderId}/assign-partner`, { partnerId })),
  deliveryPartnerOrders: (params = {}) => data(http.get("/api/v1/orders", { params })),
  deliveryPartnerProfile: () => data(http.get("/api/v1/partner/me")),
  orderTracking: (orderId) => data(http.get(`/api/v1/orders/${encodeURIComponent(orderId)}/tracking`)),
  shareDeliveryLocation: (orderId, point) => data(http.post(`/api/v1/orders/${encodeURIComponent(orderId)}/partner-location`, point)),
  stopDeliveryLocation: (orderId) => data(http.delete(`/api/v1/orders/${encodeURIComponent(orderId)}/partner-location`)),
  partnerAvailability: (isAvailable) => data(http.post("/api/v1/partner/availability", { isAvailable })),
  storeDisputes: (storeId) => data(http.get("/api/v1/disputes", { params: { storeId } })),
  adminOverview: () => data(http.get("/api/admin/overview")),
  adminFounderSummary: () => data(http.get("/api/admin/founder-summary")),
  adminTickets: () => data(http.get("/api/admin/tickets")),
  adminStores: () => data(http.get("/api/admin/stores")),
  adminStoreKyc: (id) => data(http.get(`/api/admin/stores/${id}/kyc`)),
  adminUpdateStore: (id, body) => data(http.patch(`/api/admin/stores/${id}/kyc`, body)),
  adminDisputes: () => data(http.get("/api/v1/disputes")),
  resolveDispute: (id, body = {}) => data(http.post(`/api/v1/disputes/${id}/resolve`, {
    status: body.status || (body.resolution === "rejected" ? "rejected" : "resolved_for_user"),
    refundAmount: body.refundAmount !== undefined
      ? Number(body.refundAmount || 0)
      : (body.resolution === "rejected" ? 0 : Number(body.amount || 0)),
    resolutionSummary: body.resolutionSummary || (
      body.resolution === "rejected"
        ? "Refund request reviewed and declined."
        : "Customer refund approved to BlipOut wallet."
    ),
    ...(body.adminNotes ? { adminNotes: body.adminNotes } : {}),
  })),
  uploadStoreLogo: (id, file) => data(http.post(`/api/v1/stores/${id}/logo`, fileBody(file))),
  uploadStoreCover: (id, file) => data(http.post(`/api/v1/stores/${id}/banner`, fileBody(file))),
  generateStoreAsset: (id, body) => data(http.post(`/api/v1/stores/${id}/generate-asset`, body, { timeout: 65000 })),
  favorites: () => data(http.get("/api/v1/engagement/favorites")),
  addFavorite: (storeId) => data(http.post("/api/v1/engagement/favorites", { storeId })),
  removeFavorite: async (storeId) => {
    const favorites = await data(http.get("/api/v1/engagement/favorites"));
    const favorite = list(favorites, "favorites").find((item) => String(item.store_id || item.storeId) === String(storeId));
    if (!favorite?.id) return null;
    return data(http.delete(`/api/v1/engagement/favorites/${favorite.id}`));
  },
  community: (params) => data(http.get("/api/v1/public/community/posts", { params })),
  createPost: (body) => data(http.post("/api/v1/public/community/posts", body)),
  likePost: (id) => data(http.post(`/api/v1/public/community/posts/${id}/like`)),
  notifications: () => data(http.get("/api/v1/notifications")),
  readNotifications: () => data(http.patch("/api/v1/notifications/read-all")),
  markNotificationRead: (id) => data(http.patch(`/api/v1/notifications/${id}/read`)),
  createOrderTicket: (id, body) => data(http.post(`/api/v1/orders/${id}/tickets`, body)),
  resolveAdminTicket: (id, body) => data(http.post(`/api/admin/tickets/${id}/resolve`, body)),
  lookupTicket: (ticketNumber) => data(http.get(`/api/v1/public/tickets/${encodeURIComponent(ticketNumber)}`)),
  grievanceOfficer: () => data(http.get("/api/v1/public/grievance-officer")),
  storeReviews: (id) => data(http.get("/api/v1/engagement/reviews", { params: { storeId: id } })),
  addReview: (id, body) => data(http.post("/api/v1/engagement/reviews", { storeId: id, ...body })),
  cancelOrder: (id, body = {}) => data(http.patch(`/api/v1/orders/${id}/status`, {
    status: "cancelled",
    note: body.reason || body.note || "Customer requested cancellation.",
  })),
  aiRefund: (body) => data(http.post("/api/v1/disputes", {
    orderId: body.orderId || body.order_id,
    disputeType: body.reason || "Order issue",
    description: body.description || "",
  })),
  aiChat: async (body) => {
    const authError = (status, message) => {
      const error = new Error(message);
      error.response = { status, data: { message } };
      return error;
    };

    if (!localStorage.getItem(TOKEN_KEY)) {
      throw authError(401, "Sign in to use Blip AI. If you are already signed in, refresh your session and try again.");
    }

    try {
      return await data(http.post("/api/v1/ai/chat", {
        message: body.message,
        session_id: body.session_id,
        language: body.language || body.context?.region || "en",
        context: { page: body.context?.page || "" },
      }, { timeout: 45000 }));
    } catch (error) {
      if (error.response?.status === 401) {
        error.response.data = {
          ...error.response.data,
          message: "Your BlipOut session expired. Sign in again to continue with Blip AI.",
        };
      } else if (error.response?.status === 403) {
        error.response.data = {
          ...error.response.data,
          message: "Blip AI is available for customer and store-owner accounts.",
        };
      }
      throw error;
    }
  },
  aiScanProduct: async (file, storeId) => {
    if (!storeId || !isUuid(storeId)) throw new Error("Select your store before scanning a product.");
    const imageBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("Could not read the selected photo."));
      reader.readAsDataURL(file);
    });
    return data(http.post("/api/v1/vendor/ai-scan/product/register", {
      image_base64: imageBase64,
      mime_type: file.type,
      storeId,
    }, { timeout: 60000 }));
  },
};

const scripts = {};
export const loadScript = (src, timeoutMs = 15000) =>
  (scripts[src] ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src; s.async = true;
    const timer = window.setTimeout(() => {
      delete scripts[src];
      s.remove();
      reject(new Error("Secure checkout took too long to load. Check your connection and try again."));
    }, timeoutMs);
    s.onload = () => { window.clearTimeout(timer); resolve(); };
    s.onerror = () => {
      window.clearTimeout(timer);
      delete scripts[src];
      s.remove();
      reject(new Error("Secure checkout could not load. Check your connection and try again."));
    };
    document.body.appendChild(s);
  }));

// Admin dashboard API helpers
export const getAdminStats = () => data(http.get("/api/v1/admin/stats"));
export const getAdminUsers = () => data(http.get("/api/v1/admin/users"));
export const getPendingStores = () => data(http.get("/api/v1/admin/stores/pending"));
export const getAdminAllStores = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.search) qs.set("search", params.search);
  if (params.page) qs.set("page", String(params.page));
  return data(http.get(`/api/v1/admin/stores?${qs}`));
};
export const getAdminStoreProducts = (storeId) => data(http.get(`/api/v1/admin/stores/${storeId}/products`));
export const updateStoreApproval = (storeId, payload) => data(http.patch(`/api/v1/admin/stores/${storeId}/onboarding`, payload));
export const getAdminConfig = () => data(http.get("/api/v1/admin/config"));
export const getAdminReports = () => data(http.get("/api/v1/admin/reports/summary"));
export const patchAdminFeatureFlags = (changes) => data(http.patch("/api/v1/admin/feature-flags", { changes }));
export const patchAdminSettings = (changes) => data(http.patch("/api/v1/admin/settings", { changes }));
export const patchAdminFees = (changes) => data(http.patch("/api/v1/admin/fees", { changes }));
export const patchAdminTaxes = (changes) => data(http.patch("/api/v1/admin/taxes", { changes }));
export const getAdminLocalities = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.page) qs.set("page", String(params.page));
  return data(http.get(`/api/v1/admin/localities?${qs}`));
};
export const createAdminLocality = (payload) => data(http.post("/api/v1/admin/localities", payload));
export const setAdminStoreVisibility = (storeId, payload) => data(http.patch(`/api/v1/admin/stores/${storeId}/visibility`, payload));
export const getAdminCoupons = () => data(http.get("/api/v1/admin/coupons"));
export const createAdminCoupon = (payload) => data(http.post("/api/v1/admin/coupons", payload));
