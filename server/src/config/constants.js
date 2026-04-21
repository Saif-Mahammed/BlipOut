export const ROLES = {
  CUSTOMER: "customer",
  STORE_OWNER: "store_owner",
  ADMIN: "admin",
  LOCAL_MOBILITY_PROVIDER: "local_mobility_provider",
  THELA_VENDOR: "thela_vendor",
};

export const FEATURE_FLAGS = {
  WALLET_ENABLED: "wallet_enabled",
  STORE_ONBOARDING_FEE_ENABLED: "store_onboarding_fee_enabled",
  PRODUCT_LISTING_FEE_ENABLED: "product_listing_fee_enabled",
  STORE_VISIBILITY_FEE_ENABLED: "store_visibility_fee_enabled",
  PRODUCT_BOOST_FEE_ENABLED: "product_boost_fee_enabled",
  PLATFORM_ADD_ON_FEE_ENABLED: "platform_add_on_fee_enabled",
  DELIVERY_PROOF_ENFORCED: "delivery_proof_enforced",
  DISPUTES_ENABLED: "disputes_enabled",
  REVIEWS_ENABLED: "reviews_enabled",
  FAVORITES_ENABLED: "favorites_enabled",
  GST_ON_PLATFORM_FEES: "gst_on_platform_fees",
  GST_ON_DELIVERY_SERVICE_FEE: "gst_on_delivery_service_fee",
  PUBLIC_STORE_VISIBILITY: "public_store_visibility",
  PUBLIC_PRODUCT_VISIBILITY: "public_product_visibility",
};

export const APP_SETTINGS = {
  STORE_AUTO_APPROVAL: "store_auto_approval",
  BASE_DELIVERY_FEE: "base_delivery_fee",
  DELIVERY_DISTANCE_MULTIPLIER: "delivery_distance_multiplier",
  DELIVERY_PARTNER_PAYOUT_MODE: "delivery_partner_payout_mode",
  DELIVERY_PARTNER_PAYOUT_VALUE: "delivery_partner_payout_value",
  PLATFORM_ADD_ON_FEE_MODE: "platform_add_on_fee_mode",
  PLATFORM_ADD_ON_FEE_VALUE: "platform_add_on_fee_value",
  WALLET_MIN_TOPUP: "wallet_min_topup",
  WALLET_MAX_TOPUP: "wallet_max_topup",
  STORE_VISIBILITY_DURATION_DAYS: "store_visibility_duration_days",
  PRODUCT_BOOST_DURATION_DAYS: "product_boost_duration_days",
  DISPUTE_RETENTION_DAYS: "dispute_retention_days",
  REQUIRE_PICKUP_PROOF: "require_pickup_proof",
  REQUIRE_PACKAGE_PROOF: "require_package_proof",
  REQUIRE_HANDOVER_PROOF: "require_handover_proof",
};

export const FEE_CODES = {
  STORE_ONBOARDING: "store_onboarding_fee",
  PRODUCT_LISTING: "product_listing_fee",
  STORE_VISIBILITY: "store_visibility_fee",
  PRODUCT_BOOST: "product_boost_fee",
  PLATFORM_ADD_ON: "platform_add_on_fee",
  DELIVERY_PAYOUT: "delivery_partner_payout",
};

export const TAX_CODES = {
  PLATFORM_FEE_GST: "platform_fee_gst",
  STORE_FEE_GST: "store_fee_gst",
  DELIVERY_SERVICE_GST: "delivery_service_gst",
};

export const GST_MODES = {
  NONE: "no_gst",
  INCLUDED: "gst_included",
  EXTRA: "gst_extra",
};

export const ORDER_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  PREPARING: "preparing",
  READY_FOR_PICKUP: "ready_for_pickup",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
  DISPUTED: "disputed",
};

export const PAYMENT_STATUS = {
  PENDING: "pending",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
};

export const PAYMENT_PURPOSE = {
  ORDER_PAYMENT: "order_payment",
  STORE_ONBOARDING_FEE: "store_onboarding_fee",
  PRODUCT_LISTING_FEE: "product_listing_fee",
  STORE_VISIBILITY_FEE: "store_visibility_fee",
  PRODUCT_BOOST_FEE: "product_boost_fee",
  WALLET_TOPUP: "wallet_topup",
  WALLET_REFUND: "wallet_refund",
};

export const WALLET_DIRECTION = {
  CREDIT: "credit",
  DEBIT: "debit",
};

export const WALLET_TRANSACTION_TYPE = {
  TOPUP: "topup",
  PAYMENT: "payment",
  REFUND: "refund",
  CASHBACK: "cashback",
  ADJUSTMENT: "adjustment",
};

export const DISPUTE_STATUS = {
  OPENED: "opened",
  UNDER_REVIEW: "under_review",
  RESOLVED_FOR_USER: "resolved_for_user",
  RESOLVED_FOR_STORE: "resolved_for_store",
  REJECTED: "rejected",
};

export const PROOF_TYPES = {
  PICKUP: "pickup_photo",
  PACKAGE: "package_photo",
  HANDOVER: "handover_photo",
};

export const FILE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_UPLOAD_SIZE_BYTES = 8 * 1024 * 1024;
