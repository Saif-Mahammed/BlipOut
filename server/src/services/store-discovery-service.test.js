import { expect, test } from "@jest/globals";
import { isSponsoredStore } from "./store-service.js";

test("only currently paid Pro Discovery listings are marked sponsored", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  expect(isSponsoredStore({ listing_tier: "PRO_DISCOVERY", subscription_expires_at: "2026-12-01T00:00:00Z" }, now)).toBe(true);
  expect(isSponsoredStore({ listing_tier: "PRO_DISCOVERY", subscription_expires_at: "2026-11-29T00:00:00Z" }, now)).toBe(false);
  expect(isSponsoredStore({ listing_tier: "FREE", subscription_expires_at: "2026-12-01T00:00:00Z" }, now)).toBe(false);
});
