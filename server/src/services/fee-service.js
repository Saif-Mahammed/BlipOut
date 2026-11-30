import {
  APP_SETTINGS,
  FEE_CODES,
  FEATURE_FLAGS,
} from "../config/constants.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function getSlabAmount(metadataJson = {}, value) {
  const slabs = Array.isArray(metadataJson?.slabs) ? metadataJson.slabs : [];

  for (const slab of slabs) {
    if (value <= Number(slab.upto)) {
      return Number(slab.amount);
    }
  }

  return slabs.length ? Number(slabs[slabs.length - 1].amount) : 0;
}

function calculateConfigAmount(config, baseAmount = 0) {
  if (!config || !config.is_active) {
    return 0;
  }

  if (config.fee_type === "percentage") {
    return roundMoney((Number(baseAmount) * Number(config.percentage || 0)) / 100);
  }

  if (config.fee_type === "slab") {
    return roundMoney(getSlabAmount(config.metadata_json, baseAmount));
  }

  return roundMoney(Number(config.amount || 0));
}

export function calculateDeliveryFee({ businessConfig, distanceKm = 0 }) {
  const baseFee = Number(
    businessConfig.appSettings[APP_SETTINGS.BASE_DELIVERY_FEE] || 0
  );
  const distanceMultiplier = Number(
    businessConfig.appSettings[APP_SETTINGS.DELIVERY_DISTANCE_MULTIPLIER] || 0
  );

  return roundMoney(baseFee + Number(distanceKm || 0) * distanceMultiplier);
}

export function calculateDeliveryFeeByDistance({ distanceMeters = 0 }) {
  const units = Math.ceil(Number(distanceMeters || 0) / 150);
  return roundMoney(Math.min(units * 0.5, 15));
}

export const CONVENIENCE_FEE_BASE = 8;
export const CONVENIENCE_FEE_GST_RATE = 0;
export const CONVENIENCE_FEE_TOTAL = 8;

export function calculateDeliveryPartnerPayout({
  businessConfig,
  deliveryFee,
}) {
  const mode =
    businessConfig.appSettings[APP_SETTINGS.DELIVERY_PARTNER_PAYOUT_MODE] || "fixed";
  const value = Number(
    businessConfig.appSettings[APP_SETTINGS.DELIVERY_PARTNER_PAYOUT_VALUE] || 0
  );

  if (mode === "percentage") {
    return roundMoney((Number(deliveryFee) * value) / 100);
  }

  return roundMoney(value);
}

export function calculatePlatformFee({ businessConfig, subtotal }) {
  if (!businessConfig.featureFlags[FEATURE_FLAGS.PLATFORM_ADD_ON_FEE_ENABLED]) {
    return 0;
  }

  const feeConfig = businessConfig.feeConfigurations[FEE_CODES.PLATFORM_ADD_ON];
  return calculateConfigAmount(feeConfig, subtotal);
}

export function calculateOperationalFee({ businessConfig, code, baseAmount = 0 }) {
  const config = businessConfig.feeConfigurations[code];
  return calculateConfigAmount(config, baseAmount);
}

export function canStoreBePublic({ businessConfig, store }) {
  const flagEnabled =
    businessConfig.featureFlags[FEATURE_FLAGS.STORE_VISIBILITY_FEE_ENABLED];
  const visibilityStarted =
    !store.visibility_start_at || new Date(store.visibility_start_at) <= new Date();
  const visibilityWindowValid =
    !store.visibility_end_at || new Date(store.visibility_end_at) > new Date();

  if (
    store.is_blocklisted ||
    store.kyc_status !== "VERIFIED" ||
    store.self_delivery_enabled ||
    (store.required_photos_uploaded === true && store.photos_approved === false) ||
    !store.is_active ||
    store.onboarding_status !== "approved"
  ) {
    return false;
  }

  if (!businessConfig.featureFlags[FEATURE_FLAGS.PUBLIC_STORE_VISIBILITY]) {
    return false;
  }

  return flagEnabled
    ? store.visibility_active && visibilityStarted && visibilityWindowValid
    : true;
}

export function canProductBePublic({ businessConfig, storeVisible, product }) {
  if (!storeVisible || !product.is_active || product.visibility_status !== "active") {
    return false;
  }

  if (!businessConfig.featureFlags[FEATURE_FLAGS.PUBLIC_PRODUCT_VISIBILITY]) {
    return false;
  }

  if (businessConfig.featureFlags[FEATURE_FLAGS.PRODUCT_LISTING_FEE_ENABLED]) {
    return Boolean(product.listing_fee_paid);
  }

  return true;
}
