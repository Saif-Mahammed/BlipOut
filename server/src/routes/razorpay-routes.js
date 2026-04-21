import crypto from "crypto";
import { Router } from "express";
import Razorpay from "razorpay";
import { env } from "../config/env.js";
import { ROLES } from "../config/constants.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import {
  getPaymentByGatewayTxnId,
  recordWalletGatewayPayment,
} from "../services/gateway-payment-service.js";
import { getWalletSummary, creditWallet } from "../services/wallet-service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";

const router = Router();

function getRazorpayInstance() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

router.post(
  "/create-order",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-create-order",
    max: env.rateLimitPaymentMax,
  }),
  asyncHandler(async (req, res) => {
    const { amount } = req.body;
    if (!amount || Number(amount) < 1) {
      throw new AppError("Invalid amount.", 400, "INVALID_AMOUNT");
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new AppError(
        "Razorpay is not configured on the backend.",
        503,
        "PAYMENT_PROVIDER_UNAVAILABLE",
      );
    }

    const razorpay = getRazorpayInstance();
    const order = await razorpay.orders.create({
      amount: Math.round(Number(amount)) * 100,
      currency: "INR",
      receipt: `wallet_topup_${Date.now()}`,
      notes: { userId: req.auth.profile.id, purpose: "wallet_topup" },
    });

    res.json({ success: true, data: order });
  })
);

router.post(
  "/verify",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify",
    max: env.rateLimitPaymentMax,
  }),
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new AppError("Missing payment fields.", 400, "PAYMENT_FIELDS_REQUIRED");
    }

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      throw new AppError("Invalid payment signature.", 400, "PAYMENT_SIGNATURE_INVALID");
    }

    const userId = req.auth.profile.id;
    const creditAmount = Math.round(Number(amount));

    const result = await withTransaction(async (client) => {
      const existingPayment = await getPaymentByGatewayTxnId(
        client,
        "razorpay",
        razorpay_payment_id,
      );

      if (existingPayment) {
        const walletSummary = await getWalletSummary(client, userId);

        return {
          balance: walletSummary.wallet.current_balance,
          credited: Number(existingPayment.total_amount),
          duplicate: true,
        };
      }

      const payment = await recordWalletGatewayPayment(client, {
        userId,
        amount: creditAmount,
        gatewayProvider: "razorpay",
        gatewayTxnId: razorpay_payment_id,
        metadataJson: {
          razorpay_order_id,
          razorpay_signature,
        },
      });

      const walletCredit = await creditWallet(client, {
        userId,
        amount: creditAmount,
        transactionType: "topup",
        referenceType: "payment",
        referenceId: payment.id,
        note: `Razorpay top-up ₹${creditAmount} (${razorpay_payment_id})`,
      });

      return {
        balance: walletCredit.balance,
        credited: creditAmount,
        duplicate: false,
      };
    });

    res.json({ success: true, data: result });
  })
);

export default router;
