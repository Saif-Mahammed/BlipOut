import { AppError } from "../utils/app-error.js";

export const PRODUCT_TIERS = [
  { key: "free", label: "Free Trial", minProducts: 0, maxProducts: 100, priceRupees: 0, pricePaise: 0 },
  { key: "tier_200", label: "101–200 Products", minProducts: 101, maxProducts: 200, priceRupees: 200, pricePaise: 20000 },
  { key: "tier_400", label: "201–400 Products", minProducts: 201, maxProducts: 400, priceRupees: 300, pricePaise: 30000 },
  { key: "tier_600", label: "401–600 Products", minProducts: 401, maxProducts: 600, priceRupees: 400, pricePaise: 40000 },
  { key: "tier_800", label: "601–800 Products", minProducts: 601, maxProducts: 800, priceRupees: 500, pricePaise: 50000 },
  { key: "tier_1000", label: "801–1000 Products", minProducts: 801, maxProducts: 1000, priceRupees: 600, pricePaise: 60000 },
  { key: "tier_1200", label: "1001–1200 Products", minProducts: 1001, maxProducts: 1200, priceRupees: 700, pricePaise: 70000 },
  { key: "tier_1400", label: "1201–1400 Products", minProducts: 1201, maxProducts: 1400, priceRupees: 800, pricePaise: 80000 },
  { key: "tier_1600", label: "1401–1600 Products", minProducts: 1401, maxProducts: 1600, priceRupees: 900, pricePaise: 90000 },
  { key: "tier_1800", label: "1601–1800 Products", minProducts: 1601, maxProducts: 1800, priceRupees: 1000, pricePaise: 100000 },
  { key: "tier_2000", label: "1801–2000 Products", minProducts: 1801, maxProducts: 2000, priceRupees: 1100, pricePaise: 110000 },
];

export function getTierByKey(tierKey) {
  return PRODUCT_TIERS.find((tier) => tier.key === tierKey) || null;
}

export function getEffectiveStoreProductTier(store, now = new Date()) {
  const hasActivePaidTier =
    store?.product_tier &&
    store.product_tier !== "free" &&
    store.product_tier_expires_at &&
    new Date(store.product_tier_expires_at) > now;

  if (hasActivePaidTier) {
    const matched = getTierByKey(store.product_tier);
    if (matched) {
      return {
        ...matched,
        expiresAt: store.product_tier_expires_at,
        isActivePaid: true,
      };
    }
  }

  return {
    ...PRODUCT_TIERS[0],
    expiresAt: null,
    isActivePaid: false,
  };
}

export function getNextUpgradeTier(currentMaxProducts) {
  return PRODUCT_TIERS.find((tier) => tier.maxProducts > currentMaxProducts) || null;
}

export async function getStoreProductTierStatus(client, store) {
  const countRes = await client.query(
    `select count(*)::int as cnt
     from products
     where store_id = $1 and deleted_at is null`,
    [store.id],
  );
  const currentCount = Number(countRes.rows[0]?.cnt || 0);
  const activeTier = getEffectiveStoreProductTier(store);
  const nextTier = getNextUpgradeTier(activeTier.maxProducts);
  return {
    storeId: store.id,
    currentCount,
    activeTier,
    nextTier,
    remainingSlots: Math.max(0, activeTier.maxProducts - currentCount),
    tiers: PRODUCT_TIERS,
  };
}

export async function assertStoreCanAddProduct(client, store) {
  const status = await getStoreProductTierStatus(client, store);
  if (status.currentCount >= status.activeTier.maxProducts) {
    const nextText = status.nextTier
      ? `Upgrade to ${status.nextTier.label} (₹${status.nextTier.priceRupees}/month) to add more products.`
      : "Maximum catalog limit of 2,000 products reached.";
    throw new AppError(
      `Product limit reached (${status.currentCount}/${status.activeTier.maxProducts} on ${status.activeTier.label}). ${nextText}`,
      402,
      "PRODUCT_TIER_LIMIT_REACHED",
      status,
    );
  }
  return status;
}
