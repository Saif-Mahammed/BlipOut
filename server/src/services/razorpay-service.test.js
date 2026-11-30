import crypto from "crypto";
import { expect, test } from "@jest/globals";
import {
  assertRazorpayOrderContext,
  calculateInclusiveGstPaise,
  createRazorpayTransferReversal,
  createRazorpayRefund,
  listRazorpayTransferReversals,
  setRazorpayTransferHold,
  verifyRazorpaySignature,
} from "./razorpay-service.js";

test("Razorpay signature verification accepts the checkout success payload", () => {
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  const razorpayOrderId = "order_unit";
  const razorpayPaymentId = "pay_unit";
  const razorpaySignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  expect(() =>
    verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    }),
  ).not.toThrow();
});

test("Razorpay order context rejects account, purpose, and amount mismatches", () => {
  const razorpayOrder = {
    amount: 50000,
    notes: {
      userId: "user_1",
      purpose: "wallet_topup",
    },
  };

  expect(() =>
    assertRazorpayOrderContext(razorpayOrder, {
      userId: "user_1",
      purpose: "wallet_topup",
      amountPaise: 50000,
    }),
  ).not.toThrow();
  expect(() =>
    assertRazorpayOrderContext(razorpayOrder, { userId: "user_2" }),
  ).toThrow("signed-in account");
  expect(() =>
    assertRazorpayOrderContext(razorpayOrder, { purpose: "store_onboarding" }),
  ).toThrow("purpose");
  expect(() =>
    assertRazorpayOrderContext(razorpayOrder, { amountPaise: 49900 }),
  ).toThrow("amount");
});

test("Inclusive GST paise calculation follows the configured gross payment amount", () => {
  expect(calculateInclusiveGstPaise(49900)).toBe(7612);
  expect(calculateInclusiveGstPaise(9900)).toBe(1510);
  expect(calculateInclusiveGstPaise(0)).toBe(0);
});

test("Razorpay refunds send the stable idempotency key", async () => {
  const originalFetch = global.fetch;
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  global.fetch = async (_url, options) => {
    expect(options.headers["X-Refund-Idempotency"]).toBe("refund_key_123456");
    expect(JSON.parse(options.body)).toEqual({ amount: 500 });
    return { ok: true, json: async () => ({ id: "rfnd_unit" }) };
  };

  try {
    await expect(createRazorpayRefund("pay_unit", { amount: 500 }, {
      idempotencyKey: "refund_key_123456",
    })).resolves.toMatchObject({ id: "rfnd_unit" });
  } finally {
    global.fetch = originalFetch;
  }
});

test("uncertain Razorpay refund responses are surfaced for safe retry", async () => {
  const originalFetch = global.fetch;
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });

  try {
    await expect(createRazorpayRefund("pay_unit", { amount: 500 }, {
      idempotencyKey: "refund_key_123456",
    })).rejects.toMatchObject({ code: "RAZORPAY_REFUND_UNCERTAIN", statusCode: 503 });
  } finally {
    global.fetch = originalFetch;
  }
});

test("Razorpay transfer hold can be released only through the authenticated Route API", async () => {
  const originalFetch = global.fetch;
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  global.fetch = async (url, options) => {
    expect(url).toBe("https://api.razorpay.com/v1/transfers/tr_1234567890");
    expect(options.method).toBe("PATCH");
    expect(JSON.parse(options.body)).toEqual({ on_hold: false });
    return { ok: true, json: async () => ({ id: "tr_1234567890", on_hold: false }) };
  };
  try {
    await expect(setRazorpayTransferHold("tr_1234567890", false)).resolves.toMatchObject({ on_hold: false });
  } finally {
    global.fetch = originalFetch;
  }
});

test("Razorpay transfer reversal is scoped to one transfer and carries its operation key", async () => {
  const originalFetch = global.fetch;
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  global.fetch = async (url, options) => {
    expect(url).toBe("https://api.razorpay.com/v1/transfers/tr_1234567890/reversals");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({ amount: 2500, notes: { operationKey: "cancel_order_1" } });
    return { ok: true, json: async () => ({ id: "rev_unit", transfer_id: "tr_1234567890", amount: 2500 }) };
  };
  try {
    await expect(createRazorpayTransferReversal("tr_1234567890", 2500, "cancel_order_1"))
      .resolves.toMatchObject({ id: "rev_unit", transfer_id: "tr_1234567890" });
  } finally {
    global.fetch = originalFetch;
  }
});

test("Razorpay transfer reversals can be reconciled before retrying", async () => {
  const originalFetch = global.fetch;
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  global.fetch = async (url, options) => {
    expect(url).toBe("https://api.razorpay.com/v1/transfers/tr_1234567890/reversals");
    expect(options.method).toBeUndefined();
    return { ok: true, json: async () => ({ items: [{ id: "rev_unit", amount: 2500 }] }) };
  };
  try {
    await expect(listRazorpayTransferReversals("tr_1234567890"))
      .resolves.toEqual([{ id: "rev_unit", amount: 2500 }]);
  } finally {
    global.fetch = originalFetch;
  }
});
