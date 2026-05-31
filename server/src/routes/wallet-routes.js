import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getWallet,
  getWalletTransactions,
  topupWallet,
} from "../controllers/wallet-controller.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { env } from "../config/env.js";
import { validate } from "../middleware/validate.js";
import { walletTopupSchema } from "../validators/wallet.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { debitWallet } from "../services/wallet-service.js";
import { ROLES, WALLET_TRANSACTION_TYPE } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

const router = Router();

router.get("/", asyncHandler(getWallet));
router.get(
  "/transactions",
  createRateLimiter({
    prefix: "wallet-transactions",
    max: 30,
    windowMs: 60 * 1000,
    keyBy: "user",
  }),
  asyncHandler(getWalletTransactions),
);
router.post(
  "/topups",
  createRateLimiter({
    prefix: "wallet-topups",
    max: env.rateLimitWalletMax,
  }),
  validate({ body: walletTopupSchema }),
  asyncHandler(topupWallet),
);

// Withdrawal request — deducts from wallet, admin processes the bank transfer
router.post(
  "/withdrawal-requests",
  createRateLimiter({ prefix: "wallet-withdraw", max: 5, windowMs: 60 * 1000, keyBy: "user" }),
  asyncHandler(async (req, res) => {
    if (req.auth.profile.default_role === ROLES.CUSTOMER) {
      throw new AppError("Customer wallet withdrawals are not available.", 403, "CUSTOMER_WITHDRAWALS_DISABLED");
    }

    const amount = Number(req.body?.amount);
    const method = String(req.body?.method || "upi").trim().toLowerCase();
    const accountDetail = String(req.body?.accountDetail || "").trim();

    if (!Number.isFinite(amount) || amount < 10) {
      throw new AppError("Minimum withdrawal is ₹10.", 400, "WITHDRAWAL_MIN_NOT_MET");
    }
    if (!accountDetail) {
      throw new AppError("Bank account / UPI ID is required for withdrawal.", 400, "WITHDRAWAL_ACCOUNT_REQUIRED");
    }

    const txn = await withTransaction(async (client) => {
      const walletRow = await client.query(
        "select current_balance from wallets where user_id=$1 for update",
        [req.auth.profile.id],
      );
      const balance = Number(walletRow.rows[0]?.current_balance || 0);
      if (balance < amount) {
        throw new AppError("Insufficient wallet balance.", 400, "WALLET_INSUFFICIENT_BALANCE");
      }
      const debitResult = await debitWallet(client, {
        userId: req.auth.profile.id,
        amount,
        transactionType: WALLET_TRANSACTION_TYPE.WITHDRAWAL,
        referenceType: "withdrawal",
        note: `Withdrawal request via ${method} to ${accountDetail}`,
      });
      await client.query(
        `insert into wallet_withdrawal_requests
           (user_id, amount, method, account_detail, wallet_txn_id, status)
         values ($1,$2,$3,$4,$5,'pending')`,
        [req.auth.profile.id, amount, method, accountDetail, debitResult.transaction.id],
      );
      return debitResult;
    });

    res.status(201).json({
      success: true,
      data: {
        txnId: txn.transaction.id,
        amount,
        method,
        status: "pending",
        message: "Withdrawal request submitted. Processing within 1-2 business days.",
      },
    });
  }),
);

// List own withdrawal requests
router.get(
  "/withdrawal-requests",
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `select wt.id, wt.amount, wt.note, wt.created_at,
              wt.status, wt.transaction_type,
              wwr.method, wwr.account_detail, wwr.status as request_status, wwr.admin_note
       from wallet_transactions wt
       join wallets w on w.id = wt.wallet_id
       left join wallet_withdrawal_requests wwr on wwr.wallet_txn_id = wt.id
       where w.user_id = $1 and wt.transaction_type = 'withdrawal'
       order by wt.created_at desc limit 20`,
      [req.auth.profile.id],
    );
    res.json({ success: true, data: rows });
  }),
);

export default router;
