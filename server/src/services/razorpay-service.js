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
