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

const router = Router();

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
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (!signature || signature !== expectedSignature) {
    throw new AppError("Invalid Razorpay webhook signature.", 400, "WEBHOOK_SIGNATURE_INVALID");
  }
}

router.post(
  "/razorpay",
  asyncHandler(async (req, res) => {
    verifyWebhookSignature(req);

    const event = String(req.body?.event || "");
    const payment = req.body?.payload?.payment?.entity || null;
    const order = req.body?.payload?.order?.entity || null;

    if (event === "payment.captured" && payment?.id) {
      const userId = payment.notes?.userId || order?.notes?.userId || null;
      const amount = Math.round(Number(payment.amount || 0)) / 100;

      if (userId && Number.isFinite(amount) && amount > 0) {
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
  }),
);

export default router;
