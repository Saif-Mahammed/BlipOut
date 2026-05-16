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

export async function createRazorpayRefund(paymentId, payload) {
  const razorpay = getRazorpayInstance();
  try {
    return await razorpay.payments.refund(paymentId, payload);
  } catch (error) {
    throw new AppError(
      error?.error?.description || error?.message || "Could not create Razorpay refund.",
      502,
      "RAZORPAY_REFUND_FAILED",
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
