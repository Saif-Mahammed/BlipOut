import { beforeEach, expect, test } from "@jest/globals";
import { issueDeliveryOtp, matchesDeliveryOtp, readDeliveryOtp } from "./delivery-otp-service.js";

beforeEach(() => {
  process.env.DELIVERY_OTP_ENCRYPTION_KEY = "b".repeat(64);
});

test("delivery OTP is four digits, encrypted at rest, and verified by constant-time digest", () => {
  const otp = issueDeliveryOtp();
  expect(otp.otp).toMatch(/^\d{4}$/);
  expect(otp.ciphertext).not.toContain(otp.otp);
  expect(readDeliveryOtp(otp.ciphertext)).toBe(otp.otp);
  expect(matchesDeliveryOtp(otp.otp, otp.hash)).toBe(true);
  expect(matchesDeliveryOtp("0000", otp.hash)).toBe(false);
});
