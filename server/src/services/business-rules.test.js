import assert from "node:assert/strict";
import test from "node:test";
import { calculateDeliveryFeeByDistance } from "./fee-service.js";
import { calculateVendorEarnings } from "./vendor-service.js";

test("locked delivery pricing uses Rs 0.50 per 150m capped at Rs 15", () => {
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 150 }), 0.5);
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 300 }), 1);
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 750 }), 2.5);
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 1000 }), 3.5);
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 5000 }), 15);
  assert.equal(calculateDeliveryFeeByDistance({ distanceMeters: 10000 }), 15);
});

test("locked vendor commission formulas match BlipOut launch rules", () => {
  assert.deepEqual(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 0 }), {
    commission: 0,
    vendorNet: 1000,
  });
  assert.deepEqual(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 2 }), {
    commission: 20,
    vendorNet: 980,
  });
  assert.deepEqual(calculateVendorEarnings({ itemsTotal: 1000, commissionRate: 3 }), {
    commission: 30,
    vendorNet: 970,
  });
});
