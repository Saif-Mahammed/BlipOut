import crypto from "crypto";
import { Router } from "express";
import { env } from "../config/env.js";
import { withTransaction } from "../db/transaction.js";
import {
  getPaymentByGatewayTxnId,
  recordWalletGatewayPayment,
} from "../services/gateway-payment-service.js";
import { creditWallet } from "../services/wallet-service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

const router = Router();
export const razorpayWebhookLimiter = createRateLimiter({
  prefix: "razorpay-webhook",
  windowMs: 60 * 1000,
  max: 50,
  keyBy: "ip",
  message: "Too many webhook requests.",
});

function signaturesMatch(expectedSignature, receivedSignature) {
  const expected = Buffer.from(String(expectedSignature || ""), "hex");
  const received = Buffer.from(String(receivedSignature || ""), "hex");

  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

function getWebhookPayload(req) {
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError("Webhook body must be sent as raw JSON.", 400, "WEBHOOK_BODY_INVALID");
  }

  try {
    return JSON.parse(req.body.toString("utf8"));
  } catch {
    throw new AppError("Webhook body is not valid JSON.", 400, "WEBHOOK_JSON_INVALID");
  }
}

function verifyWebhookSignature(req) {
  if (!env.razorpayWebhookSecret) {
    throw new AppError(
      "Razorpay webhook secret is not configured.",
      503,
      "RAZORPAY_WEBHOOK_NOT_CONFIGURED",
    );
  }

  const signature = req.headers["x-razorpay-signature"];
  const expectedSignature = crypto
    .createHmac("sha256", env.razorpayWebhookSecret)
    .update(req.body)
    .digest("hex");

  if (!signature) {
    throw new AppError("Razorpay webhook signature is required.", 401, "WEBHOOK_SIGNATURE_REQUIRED");
  }

  if (!signaturesMatch(expectedSignature, signature)) {
    throw new AppError("Invalid Razorpay webhook signature.", 401, "WEBHOOK_SIGNATURE_INVALID");
  }
}

export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
    verifyWebhookSignature(req);

    const payload = getWebhookPayload(req);
    const event = String(payload?.event || "");
    const payment = payload?.payload?.payment?.entity || null;
    const order = payload?.payload?.order?.entity || null;

    if (event === "payment.captured" && payment?.id) {
      const userId = payment.notes?.userId || order?.notes?.userId || null;
      const purpose = payment.notes?.purpose || order?.notes?.purpose || null;
      const amount = Math.round(Number(payment.amount || 0)) / 100;

      if (purpose === "wallet_topup" && userId && Number.isFinite(amount) && amount > 0) {
        await withTransaction(async (client) => {
          const existingPayment = await getPaymentByGatewayTxnId(
            client,
            "razorpay",
            payment.id,
          );

          if (existingPayment) {
            return;
          }

          const recordedPayment = await recordWalletGatewayPayment(client, {
            userId,
            amount,
            gatewayProvider: "razorpay",
            gatewayTxnId: payment.id,
            metadataJson: {
              source: "razorpay_webhook",
              razorpay_order_id: payment.order_id || order?.id || null,
              event,
            },
          });

          await creditWallet(client, {
            userId,
            amount,
            transactionType: "topup",
            referenceType: "payment",
            referenceId: recordedPayment.id,
            note: `Razorpay captured payment ${payment.id}`,
          });
        });
      }
    }

    if (event === "payment.failed" || event === "order.paid") {
      res.json({ success: true, handled: true });
      return;
    }

    res.json({ success: true, handled: event === "payment.captured" });
});

router.post("/razorpay", razorpayWebhookLimiter, handleRazorpayWebhook);
// Accept the legacy URL already configured in some Razorpay dashboards.
router.post("/razorpay/webhook", razorpayWebhookLimiter, handleRazorpayWebhook);

export default router;
