import crypto from "crypto";
import { Router } from "express";
import ipaddr from "ipaddr.js";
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

const RAZORPAY_WEBHOOK_IPS = [
  "103.21.58.0/24",
  "103.21.59.0/24",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "108.162.192.0/18",
  "131.0.72.0/22",
  "141.101.64.0/18",
  "162.158.0.0/15",
  "172.64.0.0/13",
  "173.245.48.0/20",
  "188.114.96.0/20",
  "190.93.240.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
];

function isRazorpayIp(rawIp) {
  try {
    const addr = ipaddr.process(rawIp);
    return RAZORPAY_WEBHOOK_IPS.some((cidr) => {
      const [range, bits] = ipaddr.parseCIDR(cidr);
      return addr.kind() === range.kind() && addr.match(range, bits);
    });
  } catch {
    return false;
  }
}

function razorpayIpGuard(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || "";
  if (process.env.NODE_ENV === "production" && !isRazorpayIp(ip)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  return next();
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
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (!signature || signature !== expectedSignature) {
    throw new AppError("Invalid Razorpay webhook signature.", 400, "WEBHOOK_SIGNATURE_INVALID");
  }
}

router.post(
  "/razorpay",
  razorpayIpGuard,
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
