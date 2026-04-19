import crypto from "crypto";
import { Router } from "express";
import Razorpay from "razorpay";
import { ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { requireRole } from "../middleware/require-role.js";
import { asyncHandler } from "../utils/async-handler.js";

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
  asyncHandler(async (req, res) => {
    const { amount } = req.body;
    if (!amount || Number(amount) < 1) {
      return res.status(400).json({ success: false, error: "Invalid amount" });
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
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount } = req.body;
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, error: "Invalid payment signature" });
    }

    const userId = req.auth.profile.id;
    const wallet = await query("select id from wallets where user_id = $1", [userId]);

    if (!wallet.rows.length) {
      return res.status(404).json({ success: false, error: "Wallet not found" });
    }

    const walletId = wallet.rows[0].id;
    const creditAmount = Math.round(Number(amount));

    await query(
      `update wallets
       set current_balance = current_balance + $1,
           total_credited = total_credited + $1,
           updated_at = now()
       where id = $2`,
      [creditAmount, walletId]
    );

    await query(
      `insert into wallet_transactions
       (wallet_id, transaction_type, amount, direction, note, reference_type, reference_id)
       values ($1, 'topup', $2, 'credit', $3, 'razorpay', $4)`,
      [walletId, creditAmount, `Razorpay top-up ₹${creditAmount}`, razorpay_payment_id]
    );

    res.json({ success: true, data: { credited: creditAmount } });
  })
);

export default router;
