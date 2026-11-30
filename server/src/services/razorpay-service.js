import crypto from "crypto";
import Razorpay from "razorpay";
import { AppError } from "../utils/app-error.js";

function signaturesMatch(expectedSignature, receivedSignature) {
  const expected = Buffer.from(String(expectedSignature || ""), "hex");
  const received = Buffer.from(String(receivedSignature || ""), "hex");

  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

export function assertRazorpayConfigured() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      "Razorpay is not configured on the backend.",
      503,
      "PAYMENT_PROVIDER_UNAVAILABLE",
    );
  }
}

export function getRazorpayInstance() {
  assertRazorpayConfigured();
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

export async function createRazorpayOrder(payload) {
  const razorpay = getRazorpayInstance();
  return razorpay.orders.create(payload);
}

export async function createRazorpayRefund(paymentId, payload, { idempotencyKey } = {}) {
  assertRazorpayConfigured();
  if (!paymentId) {
    throw new AppError("Razorpay payment id is required for a refund.", 400, "PAYMENT_ID_REQUIRED");
  }
  if (!/^[A-Za-z0-9_-]{10,255}$/.test(String(idempotencyKey || ""))) {
    throw new AppError("A valid refund idempotency key is required.", 400, "REFUND_IDEMPOTENCY_KEY_REQUIRED");
  }

  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
          "Content-Type": "application/json",
          "X-Refund-Idempotency": idempotencyKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const description = result?.error?.description || result?.error?.reason || "Razorpay rejected the refund request.";
      const uncertain = response.status === 409 || response.status === 429 || response.status >= 500;
      throw new AppError(
        uncertain ? "Razorpay refund result is uncertain; retry with the same idempotency key." : description,
        uncertain ? 503 : 502,
        uncertain ? "RAZORPAY_REFUND_UNCERTAIN" : "RAZORPAY_REFUND_REJECTED",
        { providerStatus: response.status, providerCode: result?.error?.code || null },
      );
    }
    return result;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      "Razorpay refund result is uncertain; retry with the same idempotency key.",
      503,
      "RAZORPAY_REFUND_UNCERTAIN",
    );
  }
}

export async function setRazorpayTransferHold(transferId, onHold) {
  assertRazorpayConfigured();
  if (!/^tr_[A-Za-z0-9]+$/.test(String(transferId || ""))) {
    throw new AppError("A valid Razorpay transfer id is required.", 400, "TRANSFER_ID_INVALID");
  }
  const response = await fetch(`https://api.razorpay.com/v1/transfers/${encodeURIComponent(transferId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ on_hold: Boolean(onHold) }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(
      "Razorpay could not update the seller transfer hold.",
      response.status >= 500 || response.status === 429 ? 503 : 502,
      "RAZORPAY_TRANSFER_HOLD_FAILED",
      { providerStatus: response.status, providerCode: result?.error?.code || null },
    );
  }
  return result;
}

export async function listRazorpayTransferReversals(transferId) {
  assertRazorpayConfigured();
  if (!/^tr_[A-Za-z0-9]+$/.test(String(transferId || ""))) {
    throw new AppError("A valid Razorpay transfer id is required.", 400, "TRANSFER_ID_INVALID");
  }
  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/transfers/${encodeURIComponent(transferId)}/reversals`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError("Razorpay reversal status is uncertain; retry the same refund operation.", 503, "RAZORPAY_REVERSAL_UNCERTAIN");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError("Razorpay could not confirm transfer reversals.", response.status >= 500 || response.status === 429 ? 503 : 502, "RAZORPAY_REVERSAL_LOOKUP_FAILED", {
      providerStatus: response.status,
      providerCode: result?.error?.code || null,
    });
  }
  return Array.isArray(result.items) ? result.items : [];
}

export async function createRazorpayTransferReversal(transferId, amountPaise, operationKey) {
  assertRazorpayConfigured();
  if (!/^tr_[A-Za-z0-9]+$/.test(String(transferId || ""))) {
    throw new AppError("A valid Razorpay transfer id is required.", 400, "TRANSFER_ID_INVALID");
  }
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new AppError("A valid reversal amount of at least ₹1 is required.", 400, "TRANSFER_REVERSAL_AMOUNT_INVALID");
  }
  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/transfers/${encodeURIComponent(transferId)}/reversals`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: amountPaise, notes: { operationKey } }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError("Razorpay reversal result is uncertain; retry the same refund operation.", 503, "RAZORPAY_REVERSAL_UNCERTAIN");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const uncertain = response.status === 409 || response.status === 429 || response.status >= 500;
    throw new AppError(
      uncertain ? "Razorpay reversal result is uncertain; retry the same refund operation." : "Razorpay could not reverse the seller transfer.",
      uncertain ? 503 : 502,
      uncertain ? "RAZORPAY_REVERSAL_UNCERTAIN" : "RAZORPAY_REVERSAL_FAILED",
      { providerStatus: response.status, providerCode: result?.error?.code || null },
    );
  }
  return result;
}

export async function fetchRazorpayRouteAccount(accountId, { expectedEmail, expectedLegalBusinessName } = {}) {
  assertRazorpayConfigured();
  if (!/^acc_[A-Za-z0-9]{8,}$/.test(String(accountId || ""))) {
    throw new AppError("A valid Razorpay Route account id is required.", 400, "ROUTE_ACCOUNT_ID_INVALID");
  }
  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v2/accounts/${encodeURIComponent(accountId)}`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError("Razorpay Route account could not be verified right now.", 503, "ROUTE_ACCOUNT_VERIFICATION_UNAVAILABLE");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError("Razorpay Route account could not be verified.", 422, "ROUTE_ACCOUNT_NOT_FOUND", { providerStatus: response.status });
  }
  if (result.id !== accountId || result.type !== "route" || result.status === "suspended") {
    throw new AppError("Razorpay Route account is not active and eligible for transfers.", 422, "ROUTE_ACCOUNT_NOT_ELIGIBLE");
  }
  if ((expectedEmail && String(result.email || "").trim().toLowerCase() !== String(expectedEmail).trim().toLowerCase())
      || (expectedLegalBusinessName && String(result.legal_business_name || "").trim().toLowerCase() !== String(expectedLegalBusinessName).trim().toLowerCase())) {
    throw new AppError("Razorpay Route account details do not match this seller application.", 422, "ROUTE_ACCOUNT_SELLER_MISMATCH");
  }
  return result;
}

export async function createRazorpayRouteLinkedAccount(payload, { idempotencyKey } = {}) {
  assertRazorpayConfigured();
  if (!/^[A-Za-z0-9._:-]{10,120}$/.test(String(idempotencyKey || ""))) {
    throw new AppError("A valid Razorpay account idempotency key is required.", 400, "ROUTE_ACCOUNT_IDEMPOTENCY_REQUIRED");
  }
  const response = await fetch("https://api.razorpay.com/v2/accounts", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!response) throw new AppError("Razorpay Route onboarding result is uncertain; retry using the same application.", 503, "ROUTE_ACCOUNT_CREATE_UNCERTAIN");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const uncertain = response.status === 409 || response.status === 429 || response.status >= 500;
    throw new AppError(
      uncertain ? "Razorpay Route onboarding result is uncertain; retry using the same application." : (result?.error?.description || "Razorpay rejected seller account onboarding."),
      uncertain ? 503 : 422,
      uncertain ? "ROUTE_ACCOUNT_CREATE_UNCERTAIN" : "ROUTE_ACCOUNT_CREATE_REJECTED",
      { providerStatus: response.status, providerCode: result?.error?.code || null },
    );
  }
  if (!/^acc_[A-Za-z0-9]{8,}$/.test(String(result.id || "")) || result.type !== "route") {
    throw new AppError("Razorpay returned an invalid linked account.", 502, "ROUTE_ACCOUNT_RESPONSE_INVALID");
  }
  return result;
}

export function calculateInclusiveGstPaise(amountPaise, gstRate = 18) {
  const totalPaise = Number(amountPaise);
  const rate = Number(gstRate);

  if (!Number.isFinite(totalPaise) || totalPaise <= 0 || !Number.isFinite(rate) || rate <= 0) {
    return 0;
  }

  return Math.round((totalPaise * rate) / (100 + rate));
}

export function verifyRazorpaySignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  assertRazorpayConfigured();
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw new AppError("Missing payment fields.", 400, "PAYMENT_FIELDS_REQUIRED");
  }

  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (!signaturesMatch(expectedSignature, razorpaySignature)) {
    throw new AppError("Invalid payment signature.", 400, "PAYMENT_SIGNATURE_INVALID");
  }
}

export async function fetchPaidRazorpayOrder(razorpayOrderId) {
  const razorpay = getRazorpayInstance();
  let razorpayOrder = null;
  try {
    razorpayOrder = await razorpay.orders.fetch(razorpayOrderId);
  } catch {
    throw new AppError("Razorpay order was not found.", 400, "PAYMENT_ORDER_NOT_FOUND");
  }

  if (!razorpayOrder || razorpayOrder.status !== "paid") {
    throw new AppError(
      "Payment has not been marked paid by Razorpay.",
      400,
      "PAYMENT_ORDER_NOT_PAID",
    );
  }

  return razorpayOrder;
}

export async function fetchPaidRazorpayPaymentLink(paymentLinkId) {
  const razorpay = getRazorpayInstance();
  let paymentLink = null;
  try {
    paymentLink = await razorpay.paymentLink.fetch(paymentLinkId);
  } catch {
    throw new AppError("Razorpay payment link was not found.", 400, "PAYMENT_LINK_NOT_FOUND");
  }

  if (!paymentLink || paymentLink.status !== "paid") {
    throw new AppError(
      "Payment link has not been marked paid by Razorpay.",
      400,
      "PAYMENT_LINK_NOT_PAID",
    );
  }

  return paymentLink;
}

export function assertRazorpayOrderContext(
  razorpayOrder,
  {
    userId,
    purpose,
    amountPaise,
  },
) {
  const notes = razorpayOrder?.notes || {};

  if (userId && notes.userId !== userId) {
    throw new AppError(
      "This payment order does not belong to the signed-in account.",
      403,
      "PAYMENT_ACCOUNT_MISMATCH",
    );
  }

  if (purpose && notes.purpose !== purpose) {
    throw new AppError("Payment purpose mismatch.", 400, "PAYMENT_PURPOSE_MISMATCH");
  }

  if (amountPaise && Number(razorpayOrder.amount) !== Number(amountPaise)) {
    throw new AppError("Payment amount mismatch.", 400, "PAYMENT_AMOUNT_MISMATCH");
  }
}
