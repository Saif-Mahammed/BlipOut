import {
  getConfigNumber,
} from "./platform-config-service.js";

function normalizeVendorType(value) {
  const normalized = String(value || "KIRANA").trim().toUpperCase();
  if (normalized === "THELA" || normalized === "BIG_STORE" || normalized === "KIRANA") {
    return normalized;
  }
  return "KIRANA";
}

export async function getCommissionRateForVendor(vendor = {}) {
  const vendorType = normalizeVendorType(vendor.vendor_type);
  if (vendorType === "THELA") return getConfigNumber("thela_commission_rate", 0);
  if (vendorType === "BIG_STORE") return getConfigNumber("big_store_commission_rate", 3);
  return getConfigNumber("kirana_commission_rate", 2);
}

export function canVendorGoLive(vendor = {}) {
  return (
    vendor.profile_complete === true &&
    vendor.required_photos_uploaded === true &&
    vendor.photos_approved === true &&
    vendor.onboarding_status === "approved" &&
    vendor.is_blocklisted !== true
  );
}

export function normalizeVendorTypeForSnapshot(vendor = {}) {
  return normalizeVendorType(vendor.vendor_type);
}

export function calculateVendorEarnings({ itemsTotal, commissionRate }) {
  const commission = Math.round(((Number(itemsTotal || 0) * Number(commissionRate || 0)) / 100 + Number.EPSILON) * 100) / 100;
  return {
    commission,
    vendorNet: Math.round((Number(itemsTotal || 0) - commission + Number.EPSILON) * 100) / 100,
  };
}
