import { expect, test } from "@jest/globals";
import { convenienceFeeForSubtotal } from "./pricing-service.js";

const feeConfig = {
  convenienceFeeEnabled: true,
  convenienceFeeLowAmount: 2,
  convenienceFeeLowThreshold: 50,
  convenienceFeeAmount: 8,
};

test("charges ₹2 for a ₹1–₹50 order subtotal", () => {
  expect(convenienceFeeForSubtotal(1, feeConfig)).toBe(2);
  expect(convenienceFeeForSubtotal(50, feeConfig)).toBe(2);
});

test("charges ₹8 above a ₹50 order subtotal", () => {
  expect(convenienceFeeForSubtotal(50.01, feeConfig)).toBe(8);
  expect(convenienceFeeForSubtotal(100, feeConfig)).toBe(8);
});

test("respects the platform fee disable switch", () => {
  expect(convenienceFeeForSubtotal(10, { ...feeConfig, convenienceFeeEnabled: false })).toBe(0);
});
