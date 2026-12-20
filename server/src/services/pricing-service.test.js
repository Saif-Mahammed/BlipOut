import { expect, test } from "@jest/globals";
import { convenienceFeeForSubtotal } from "./pricing-service.js";

const feeConfig = {
  convenienceFeeEnabled: true,
  convenienceFeeLowAmount: 3,
  convenienceFeeLowThreshold: 50,
  convenienceFeeAmount: 3,
};

test("charges ₹3 for a ₹1–₹50 order subtotal", () => {
  expect(convenienceFeeForSubtotal(1, feeConfig)).toBe(3);
  expect(convenienceFeeForSubtotal(50, feeConfig)).toBe(3);
});

test("charges ₹3 above a ₹50 order subtotal", () => {
  expect(convenienceFeeForSubtotal(50.01, feeConfig)).toBe(3);
  expect(convenienceFeeForSubtotal(100, feeConfig)).toBe(3);
});

test("respects the platform fee disable switch", () => {
  expect(convenienceFeeForSubtotal(10, { ...feeConfig, convenienceFeeEnabled: false })).toBe(0);
});
