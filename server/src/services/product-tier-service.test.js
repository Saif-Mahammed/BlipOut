import { describe, expect, jest, test } from "@jest/globals";
import {
  PRODUCT_TIERS,
  assertStoreCanAddProduct,
  getEffectiveStoreProductTier,
  getTierByKey,
} from "./product-tier-service.js";

describe("product-tier-service", () => {
  test("defines 11 tiers from free (100) up to 2000 products for Rs 1100", () => {
    expect(PRODUCT_TIERS).toHaveLength(11);
    expect(getTierByKey("free")).toMatchObject({ maxProducts: 100, priceRupees: 0 });
    expect(getTierByKey("tier_200")).toMatchObject({ maxProducts: 200, priceRupees: 200 });
    expect(getTierByKey("tier_400")).toMatchObject({ maxProducts: 400, priceRupees: 300 });
    expect(getTierByKey("tier_1000")).toMatchObject({ maxProducts: 1000, priceRupees: 600 });
    expect(getTierByKey("tier_2000")).toMatchObject({ maxProducts: 2000, priceRupees: 1100 });
  });

  test("falls back to free 100-product tier when paid tier is expired", () => {
    const expired = getEffectiveStoreProductTier({
      product_tier: "tier_400",
      product_tier_expires_at: "2020-01-01T00:00:00.000Z",
    });
    expect(expired.key).toBe("free");
    expect(expired.maxProducts).toBe(100);
  });

  test("throws 402 PRODUCT_TIER_LIMIT_REACHED when store hits its limit", async () => {
    const client = { query: jest.fn().mockResolvedValueOnce({ rows: [{ cnt: 100 }] }) };
    await expect(
      assertStoreCanAddProduct(client, { id: "store_1", product_tier: "free" }),
    ).rejects.toMatchObject({
      statusCode: 402,
      code: "PRODUCT_TIER_LIMIT_REACHED",
    });
  });
});
