import { API_BASE } from "@/lib/api";

export const mediaUrl = (u) => {
  if (!u || typeof u !== "string") return null;
  const trimmed = u.trim();
  if (!trimmed) return null;
  if (/^(https?:|blob:|data:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/uploads/")) return `${API_BASE}${trimmed}`;
  return trimmed;
};

export const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const toStore = (s = {}) => ({
  id: String(s.id ?? s._id ?? ""),
  thelaUserId: String(s.thela_user_id ?? s.thelaUserId ?? ""),
  name: s.business_name ?? s.businessName ?? s.name ?? s.title ?? "Store",
  logo: mediaUrl(s.logo_url ?? s.logoUrl ?? s.logo ?? null),
  image: mediaUrl(s.banner_url ?? s.bannerUrl ?? s.cover_url ?? s.cover_image ?? s.cover ?? s.image ?? s.image_url ?? s.logo_url ?? s.logo ?? null),
  specials: (Array.isArray(s.specials) ? s.specials : Array.isArray(s.specials_json) ? s.specials_json : []).map((x) => ({ name: x.name ?? x.title ?? "", price: num(x.price) })).filter((x) => x.name),
  specialsUpdatedAt: s.specials_updated_at ?? null,
  route: (s.route_today ?? s.route ?? []).map((p) => ({ lat: num(p.lat), lng: num(p.lng), at: p.at ?? p.created_at ?? null })).filter((p) => p.lat != null && (!p.at || isToday(p.at))),
  reviewCount: num(s.review_count ?? s.reviews_count ?? s.rating_count),
  category: s.category ?? s.type ?? null,
  eta: num(s.eta ?? s.eta_minutes ?? s.delivery_eta),
  rating: num(s.rating ?? s.avg_rating),
  distance: num(s.distance_km ?? s.distance),
  isOpen: s.visibility_active ?? s.visibilityActive ?? s.is_open ?? s.open ?? s.isOpen ?? true,
  isSponsored: Boolean(s.is_sponsored ?? s.isSponsored ?? (String(s.listing_tier ?? s.listingTier ?? "").toUpperCase() === "PRO_DISCOVERY" && (!s.subscription_expires_at || new Date(s.subscription_expires_at).getTime() > Date.now()))),
  listingTier: s.listing_tier ?? s.listingTier ?? null,
  legalDisclosure: s.legalDisclosure ?? s.legal_disclosure ?? null,
  deliveryEnabled: s.self_delivery_enabled ?? s.selfDeliveryEnabled ?? s.delivery_enabled ?? s.deliveryEnabled ?? false,
  pickupEnabled: s.pickup_enabled ?? true,
  vendorType: (s.vendor_type ?? s.vendorType ?? "shop").toLowerCase(),
  locationUpdatedAt: s.location_updated_at ?? null,
  isBroadcasting: Boolean(s.is_broadcasting ?? s.isBroadcasting),
  callNumber: s.call_number ?? s.callNumber ?? null,
  callFormatted: (s.call_number ?? s.callNumber) ? `${String(s.call_number ?? s.callNumber).slice(0, 4)}-${String(s.call_number ?? s.callNumber).slice(4)}` : null,
  status: (s.onboarding_status ?? s.onboardingStatus ?? s.status ?? s.approval_status ?? "approved").toLowerCase(),
  kycStatus: String(s.kyc_status ?? (s.razorpay_route_account_id ? "VERIFIED" : "PENDING_VERIFICATION")).toUpperCase(),
  owner: s.owner?.name ?? s.owner_name ?? s.owner?.phone ?? null,
  address: s.address_line_1 ?? s.addressLine1 ?? s.address?.line1 ?? s.address ?? null,
  lat: num(s.lat ?? s.latitude ?? s.location?.lat ?? s.location?.coordinates?.[1]),
  lng: num(s.lng ?? s.longitude ?? s.location?.lng ?? s.location?.coordinates?.[0]),
  items: Array.isArray(s.items) ? s.items : [],
});

export const toProduct = (p = {}) => ({
  id: String(p.id ?? p._id ?? ""),
  name: p.name ?? p.title ?? "Product",
  price: num(p.price ?? p.selling_price ?? p.sale_price) ?? 0,
  mrp: num(p.mrp ?? p.compare_price ?? p.comparePrice ?? p.compare_at_price),
  image: mediaUrl(p.image ?? p.image_url ?? p.imageUrl ?? p.images?.[0] ?? null),
  unit: p.unit ?? p.size ?? p.quantity_label ?? null,
  stockQty: num(p.stock_qty ?? p.stockQty ?? p.stock) ?? 0,
  categorySlug: p.category_slug ?? null,
  category: p.category_name || p.category?.name || (typeof p.category === "string" && p.category) || /^Category:\s*(.+)$/im.exec(p.description || "")?.[1]?.trim() || null,
  description: p.description ?? "",
  storeId: String(p.store_id ?? p.storeId ?? p.store?.id ?? p.store?._id ?? ""),
  storeName: p.store_name ?? p.store?.name ?? null,
  storeDelivery: p.store?.self_delivery_enabled ?? p.self_delivery_enabled ?? p.store?.delivery_enabled ?? p.delivery_enabled ?? null,
  inStock: (p.stock_qty ?? p.stockQty ?? p.stock) !== undefined
    ? Number(p.stock_qty ?? p.stockQty ?? p.stock) > 0
    : (p.in_stock ?? p.available ?? true) === true,
});

export const toOrder = (o = {}) => {
  const loc = o.delivery_location ?? o.location ?? o.address ?? {};
  return {
    id: String(o.id ?? o._id ?? ""),
    code: o.order_number ?? o.code ?? String(o.id ?? o._id ?? "").slice(-6).toUpperCase(),
    status: (o.status ?? "confirmed").toLowerCase(),
    paymentStatus: o.payment_status ?? o.paymentStatus ?? null,
    deliveredAt: o.delivered_at ?? o.deliveredAt ?? null,
    fulfillment: (o.fulfillment_type ?? "store_delivery") === "store_delivery" ? "delivery" : o.fulfillment_type ?? "pickup",
    total: num(o.total ?? o.amount ?? o.grand_total) ?? 0,
    createdAt: o.created_at ?? o.createdAt ?? null,
    storeName: o.store?.name ?? o.store_name ?? null,
    storeId: String(o.store_id ?? o.store?.id ?? o.store?._id ?? ""),
    deliveryPartnerId: o.delivery_partner_id ?? o.deliveryPartnerId ?? null,
    deliveryPartnerName: o.delivery_partner_name ?? o.deliveryPartnerName ?? null,
    storeLat: num(o.store?.lat ?? o.store?.latitude ?? o.store?.location?.lat ?? o.store?.location?.coordinates?.[1]),
    storeLng: num(o.store?.lng ?? o.store?.longitude ?? o.store?.location?.lng ?? o.store?.location?.coordinates?.[0]),
    storeAddress: o.store?.address?.line1 ?? (typeof o.store?.address === "string" ? o.store.address : null),
    customerName: o.customer?.name ?? o.customer_name ?? o.user?.name ?? null,
    customerPhone: o.customer?.phone ?? o.customer_phone ?? o.user?.phone ?? null,
    customerCallNumber: o.customer_call_number ?? o.customerCallNumber ?? o.customer?.call_number ?? null,
    items: (o.items ?? []).map((i) => ({
      name: i.name ?? i.product_name ?? i.product_name_snapshot ?? i.product?.name ?? "Item",
      qty: Number(i.quantity ?? i.qty ?? 1),
      price: num(i.price ?? i.unit_price ?? i.product?.price) ?? 0,
    })),
    itemCount: num(o.item_count ?? o.itemCount) ?? (Array.isArray(o.items) ? o.items.length : 0),
    lat: num(loc.lat ?? loc.latitude),
    lng: num(loc.lng ?? loc.longitude),
    addressLabel: loc.label ?? loc.formatted ?? (typeof o.address === "string" ? o.address : null),
    proofUrl: (() => { const pr = [...(o.proofs ?? [])].reverse().find((x) => x?.url || x?.file_url || x?.public_url || x?.storage_path); return o.proof_url ?? (pr ? pr.url ?? pr.file_url ?? pr.public_url ?? pr.storage_path : null); })(),
    rating: num(o.rating?.value ?? o.rating),
    cancelReason: o.cancel_reason ?? o.cancellation?.reason ?? null,
    cancelledBy: (o.cancelled_by ?? o.cancellation?.by ?? null)?.toLowerCase?.() ?? null,
    autoCancelAt: o.auto_cancel_at ?? o.accept_by ?? null,
    refund: o.refund ? { status: (o.refund.status ?? "processing").toLowerCase(), amount: num(o.refund.amount) ?? num(o.total) ?? 0, note: o.refund.note ?? o.refund.message ?? null, by: o.refund.decided_by ?? null } : null,
    buyerProtection: o.buyerProtection ?? o.buyer_protection ?? null,
    protectionState: o.protection_state ?? o.protectionState ?? null,
  };
};

export const pickToken = (d = {}) => d.token ?? d.accessToken ?? d.access_token ?? d.jwt ?? d.session?.token ?? null;

export const toDispute = (d = {}) => ({
  id: String(d.id ?? d._id ?? ""),
  orderId: String(d.order_id ?? d.order?.id ?? d.order?._id ?? ""),
  reason: d.reason ?? d.dispute_type ?? "Issue",
  description: d.description ?? d.message ?? "",
  refundRequested: !!(d.refund_requested ?? d.refundRequested),
  status: ({ opened: "open", under_review: "pending", resolved_for_user: "resolved", resolved_for_store: "resolved" }[String(d.status ?? "open").toLowerCase()] || String(d.status ?? "open").toLowerCase()),
  amount: num(d.amount ?? d.refund_amount ?? d.order?.total),
  createdAt: d.created_at ?? d.createdAt ?? null,
  customer: d.customer?.name ?? d.customer_name ?? d.customer?.phone ?? null,
  storeName: d.store?.name ?? d.store_name ?? d.order?.store?.name ?? null,
  proofUrl: d.proof_url ?? d.order?.proof_url ?? null,
});

export const toSettlement = (s = {}) => ({
  id: String(s.id ?? s._id ?? ""),
  amount: num(s.amount ?? s.net_amount) ?? 0,
  status: (s.status ?? "pending").toLowerCase(),
  period: s.period ?? s.date ?? s.created_at ?? null,
  orders: num(s.order_count ?? s.orders),
});

export const toPost = (p = {}) => ({
  id: String(p.id ?? p._id ?? ""),
  text: p.text ?? p.body ?? p.message ?? "",
  kind: (p.kind ?? p.type ?? "tip").toLowerCase(),
  author: p.author?.name ?? p.author_name ?? p.user?.name ?? "Neighbour",
  area: p.area ?? p.locality ?? null,
  storeName: p.store?.name ?? p.store_name ?? null,
  likes: num(p.likes ?? p.like_count) ?? 0,
  liked: !!(p.liked ?? p.liked_by_me),
  createdAt: p.created_at ?? p.createdAt ?? null,
});

export const toNote = (n = {}) => {
  const meta = n.data_json ?? n.metadata ?? n.data ?? {};
  const rawKind = String(n.kind ?? n.type ?? "info").toLowerCase();
  const kind = rawKind.includes("refund") ? "refund"
    : rawKind.includes("cancel") ? "cancel"
    : rawKind.includes("dispute") ? "dispute"
    : rawKind.includes("community") ? "community"
    : rawKind.includes("review") ? "review"
    : rawKind.includes("special") ? "special"
    : rawKind.includes("order") || rawKind.includes("delivery_otp") || rawKind.includes("handoff") ? "order"
    : rawKind;
  return {
    id: String(n.id ?? n._id ?? ""),
    title: n.title ?? "BlipOut",
    body: n.body ?? n.message ?? n.text ?? "",
    kind,
    link: n.link ?? n.url ?? n.action_url ?? meta.link ?? meta.url ?? null,
    orderId: n.order_id ?? n.orderId ?? meta.order_id ?? meta.orderId ?? null,
    storeId: n.store_id ?? n.storeId ?? meta.store_id ?? meta.storeId ?? null,
    thelaUserId: n.thela_user_id ?? n.thelaUserId ?? meta.thela_user_id ?? meta.thelaUserId ?? meta.thelaId ?? meta.thela_id ?? null,
    read: !!(n.read ?? n.is_read ?? n.seen),
    createdAt: n.created_at ?? n.createdAt ?? null,
  };
};

export const todaysSpecials = (s) => (s?.specials?.length && (!s.specialsUpdatedAt || isToday(s.specialsUpdatedAt)) ? s.specials : []);

export const isToday = (d) => d && new Date(d).toDateString() === new Date().toDateString();
export const pickUser = (d = {}) => {
  const user = d.user ?? d.profile ?? (d.role || d.default_role ? d : null);
  if (!user) return null;
  return {
    ...user,
    name: user.name ?? user.fullName ?? user.full_name ?? "",
    role: user.role ?? user.default_role ?? "customer",
    phone: user.phone ?? user.mobile ?? null,
    email: user.email ?? null,
    store_id: user.store_id ?? user.storeId ?? user.store?.id ?? null,
  };
};
export const pickBalance = (d = {}) => num(d.wallet?.available_balance ?? d.available_balance ?? d.balance ?? d.wallet?.balance ?? d.wallet?.current_balance ?? d.amount) ?? 0;
