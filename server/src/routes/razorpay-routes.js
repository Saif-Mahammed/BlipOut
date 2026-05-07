import crypto from "crypto";
import { Router } from "express";
import Razorpay from "razorpay";
import { env } from "../config/env.js";
import { ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import {
  getPaymentByGatewayTxnId,
  recordWalletGatewayPayment,
} from "../services/gateway-payment-service.js";
import { getWalletSummary, creditWallet } from "../services/wallet-service.js";
import { notifyWalletTopup } from "../services/whatsapp-service.js";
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
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const { amount, type } = req.body;
    const configuredAmounts = {
      thela: env.thelaSubscriptionAmountPaise,
      store: env.storeOnboardingAmountPaise,
    };
    const configuredAmount = configuredAmounts[type];
    if (configuredAmount) {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new AppError(
          "Razorpay is not configured on the backend.",
          503,
          "PAYMENT_PROVIDER_UNAVAILABLE",
        );
      }
      const razorpay = getRazorpayInstance();
      const order = await razorpay.orders.create({
        amount: configuredAmount,
        currency: "INR",
        receipt: [type, req.auth.profile.id.slice(0, 8), Date.now()].join("_"),
        notes: { userId: req.auth.profile.id, purpose: `${type}_onboarding` },
      });
      res.json({
        success: true,
        data: {
          orderId: order.id,
          amountPaise: configuredAmount,
          keyId: process.env.RAZORPAY_KEY_ID,
          currency: "INR",
        },
      });
      return;
    }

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
  "/verify-onboarding",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify-onboarding",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const {
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      storeData = {},
    } = req.body;

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      throw new AppError("Invalid payment signature.", 400, "PAYMENT_SIGNATURE_INVALID");
    }

    const { rows } = await withTransaction(async (client) => {
      const storeResult = await client.query(
        `insert into stores (
          business_name, legal_name, description, owner_user_id, onboarding_status,
          is_active, visibility_active, address_line_1, locality_name, city, state,
          pincode, latitude, longitude, phone, email, billing_address, gst_registered
        )
        values ($1,$2,$3,$4,'approved',true,true,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,false)
        returning *`,
        [
          storeData.businessName,
          storeData.legalName || storeData.businessName,
          storeData.description || "",
          req.auth.profile.id,
          storeData.address || "",
          storeData.locality || "Locality",
          storeData.city || "City",
          storeData.state || "State",
          storeData.pincode || "000000",
          storeData.lat || null,
          storeData.lon || null,
          storeData.phone || null,
          storeData.email || req.auth.profile.email || "owner@blipout.com",
          storeData.address || "",
        ],
      );
      await client.query(
        "insert into store_onboarding_payments (store_id,user_id,razorpay_payment_id,amount_paise,gst_paise,status) values ($1,$2,$3,49900,7611,'paid') on conflict (razorpay_payment_id) do nothing",
        [storeResult.rows[0].id, req.auth.profile.id, razorpay_payment_id],
      );
      return storeResult;
    });

    res.json({ success: true, data: { store: rows[0] } });
  }),
);

router.post(
  "/verify",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({
    prefix: "payments-verify",
    max: env.rateLimitPaymentMax,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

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

    const razorpay = getRazorpayInstance();
    let razorpayOrder = null;
    try {
      razorpayOrder = await razorpay.orders.fetch(razorpay_order_id);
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

    const userId = req.auth.profile.id;
    const creditAmount = Math.round(Number(razorpayOrder.amount || 0)) / 100;

    if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
      throw new AppError("Invalid Razorpay order amount.", 400, "PAYMENT_AMOUNT_INVALID");
    }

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
          razorpay_order_amount_paise: razorpayOrder.amount,
          razorpay_order_status: razorpayOrder.status,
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

    if (!result.duplicate) {
      const profileResult = await query(
        "select phone, full_name from profiles where id=$1",
        [userId],
      );
      const profile = profileResult.rows[0];
      if (profile?.phone) {
        void notifyWalletTopup({
          phone: profile.phone,
          customerName: profile.full_name?.split(" ")[0] || "there",
          amount: creditAmount,
        }).catch((error) => {
          console.warn("[whatsapp] wallet top-up notification failed", error?.message || error);
        });
      }
    }

    res.json({ success: true, data: result });
  })
);

export default router;
