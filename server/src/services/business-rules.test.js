import { expect, test } from "@jest/globals";
import { calculateDeliveryFeeByDistance } from "./fee-service.js";
import { calculateVendorEarnings } from "./vendor-service.js";

test("locked delivery pricing uses Rs 0.50 per 150m capped at Rs 15", () => {
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 150 })).toBe(0.5);
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 300 })).toBe(1);
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 750 })).toBe(2.5);
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 1000 })).toBe(3.5);
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 5000 })).toBe(15);
  expect(calculateDeliveryFeeByDistance({ distanceMeters: 10000 })).toBe(15);
});

test("locked vendor commission formulas match BlipOut launch rules", () => {
  expect(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 0 })).toEqual({
    commission: 0,
    vendorNet: 1000,
  });
  expect(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 2 })).toEqual({
    commission: 20,
    vendorNet: 980,
  });
  expect(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 3 })).toEqual({
    commission: 30,
    vendorNet: 970,
  });
});
