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
  SMART_SEARCH_ENABLED: "smart_search_enabled",
  WISHLIST_ENABLED: "wishlist_enabled",
  PRODUCT_CATEGORIES_ENABLED: "product_categories_enabled",
  INVENTORY_ENFORCEMENT_ENABLED: "inventory_enforcement_enabled",
  LIVE_ETA_ENABLED: "live_eta_enabled",
  ONE_TAP_REORDER_ENABLED: "one_tap_reorder_enabled",
  DELIVERY_TIPS_ENABLED: "delivery_tips_enabled",
  STORE_HOURS_ENABLED: "store_hours_enabled",
  ORDER_SCHEDULING_ENABLED: "order_scheduling_enabled",
  STORE_PICKUP_ENABLED: "store_pickup_enabled",
  COMMUNITY_DONATIONS_ENABLED: "community_donations_enabled",
  RIDER_SAFETY_CHECKIN_ENABLED: "rider_safety_checkin_enabled",
  AGE_VERIFICATION_ENABLED: "age_verification_enabled",
  ACCOUNT_DELETION_JOB_ENABLED: "account_deletion_job_enabled",
  DATABASE_CART_ENABLED: "database_cart_enabled",
  NOTIFY_ME_ENABLED: "notify_me_enabled",
  LOYALTY_COINS_ENABLED: "loyalty_coins_enabled",
  REFERRALS_ENABLED: "referrals_enabled",
  FLASH_DEALS_ENABLED: "flash_deals_enabled",
  SPENDING_ANALYTICS_ENABLED: "spending_analytics_enabled",
  STORE_ANALYTICS_ENABLED: "store_analytics_enabled",
  PARTNER_EARNINGS_ENABLED: "partner_earnings_enabled",
  PARTNER_RATING_ENABLED: "partner_rating_enabled",
  PDF_INVOICE_ENABLED: "pdf_invoice_enabled",
  ANNOUNCEMENT_BANNER_ENABLED: "announcement_banner_enabled",
  COUPON_ADMIN_UI_ENABLED: "coupon_admin_ui_enabled",
  BULK_PRODUCT_CSV_ENABLED: "bulk_product_csv_enabled",
  BARCODE_LOOKUP_ENABLED: "barcode_lookup_enabled",
  ACTIVE_DEVICES_ENABLED: "active_devices_enabled",
  STORE_MENU_QR_ENABLED: "store_menu_qr_enabled",
  CURSOR_ORDER_PAGINATION_ENABLED: "cursor_order_pagination_enabled",
  AI_CONTEXT_REDIS_ENABLED: "ai_context_redis_enabled",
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
  STORE_HANDOFF: "store_handoff",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
  DISPUTED: "disputed",
  DELIVERY_FAILED: "delivery_failed",
  RETURNED: "returned",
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
  PRO_DISCOVERY_SUBSCRIPTION: "pro_discovery_subscription",
  PRODUCT_BOOST_FEE: "product_boost_fee",
  WALLET_TOPUP: "wallet_topup",
  WALLET_REFUND: "wallet_refund",
  ORDER_REFUND: "order_refund",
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
  WITHDRAWAL: "withdrawal",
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
