import {
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  WALLET_DIRECTION,
  WALLET_TRANSACTION_TYPE,
} from "../config/constants.js";
import { assertCondition } from "../utils/app-error.js";
import { createPaymentRecord } from "./payment-service.js";

const WALLET_HARD_CAP = 10000;

export function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

async function getWallet(client, userId) {
  const existing = await client.query(
    "select * from wallets where user_id = $1",
    [userId]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  return {
    user_id: userId,
    current_balance: 0,
    status: "active",
    id: null,
  };
}

async function getWalletForUpdate(client, userId) {
  await client.query(
    `insert into wallets (user_id, current_balance, status)
     values ($1, 0, 'active')
     on conflict (user_id) do nothing`,
    [userId],
  );
  const result = await client.query(
    "select * from wallets where user_id = $1 for update",
    [userId],
  );
  return result.rows[0];
}

async function insertWalletTransaction(client, payload) {
  const result = await client.query(
    `
      insert into wallet_transactions (
        wallet_id,
        user_id,
        direction,
        transaction_type,
        reference_type,
        reference_id,
        amount,
        opening_balance,
        closing_balance,
        status,
        note,
        locked_until
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      returning *
    `,
    [
      payload.walletId,
      payload.userId,
      payload.direction,
      payload.transactionType,
      payload.referenceType ?? null,
      payload.referenceId ?? null,
      payload.amount,
      payload.openingBalance,
      payload.closingBalance,
      payload.status ?? PAYMENT_STATUS.PAID,
      payload.note ?? null,
      payload.lockedUntil ?? null,
    ]
  );

  return result.rows[0];
}

async function getLockedBalance(client, userId) {
  const result = await client.query(
    `select coalesce(sum(amount), 0) as locked
     from wallet_transactions
     where user_id = $1
       and direction = 'credit'
       and locked_until > now()
       and status = 'paid'`,
    [userId]
  );
  return roundMoney(Number(result.rows[0]?.locked || 0));
}

export async function getWalletTransactions(client, userId, options = {}) {
  const limit = Number.isInteger(options.limit) ? options.limit : 50;
  const offset = Number.isInteger(options.offset) ? options.offset : 0;
  const transactions = await client.query(
    `
      select *, count(*) over() as total_count
      from wallet_transactions
      where user_id = $1
      order by created_at desc
      limit $2 offset $3
    `,
    [userId, limit, offset]
  );
  const total = Number(transactions.rows[0]?.total_count || 0);

  return {
    transactions: transactions.rows.map((row) => {
      const transaction = { ...row };
      delete transaction.total_count;
      return transaction;
    }),
    total,
    limit,
    offset,
  };
}

export async function getWalletSummary(client, userId, options = {}) {
  const wallet = await getWallet(client, userId);
  const transactionSummary = await getWalletTransactions(client, userId, {
    limit: options.limit,
    offset: options.offset,
  });
  const lockedBalance = await getLockedBalance(client, userId);

  return {
    wallet: {
      ...wallet,
      locked_balance: lockedBalance,
      available_balance: roundMoney(Number(wallet.current_balance) - lockedBalance),
    },
    transactions: transactionSummary.transactions,
    total: transactionSummary.total,
    limit: transactionSummary.limit,
    offset: transactionSummary.offset,
  };
}

export async function creditWallet(client, payload) {
  const wallet = await getWalletForUpdate(client, payload.userId);
  const amount = roundMoney(payload.amount);
  const openingBalance = roundMoney(wallet.current_balance);
  const closingBalance = roundMoney(openingBalance + amount);

  const REFUND_TYPES = new Set(["refund", WALLET_TRANSACTION_TYPE.REFUND]);
  if (payload.transactionType === WALLET_TRANSACTION_TYPE.TOPUP || payload.transactionType === "topup") {
    assertCondition(
      closingBalance <= WALLET_HARD_CAP,
      `Wallet balance cannot exceed ₹${WALLET_HARD_CAP}.`,
      400,
      "WALLET_BALANCE_CAP_EXCEEDED"
    );
  } else if (REFUND_TYPES.has(payload.transactionType)) {
    assertCondition(
      closingBalance <= WALLET_HARD_CAP * 2,
      `Refund would exceed the maximum allowed wallet balance.`,
      400,
      "WALLET_BALANCE_CAP_EXCEEDED"
    );
  }

  const transaction = await insertWalletTransaction(client, {
    walletId: wallet.id,
    userId: payload.userId,
    direction: WALLET_DIRECTION.CREDIT,
    transactionType: payload.transactionType,
    referenceType: payload.referenceType,
    referenceId: payload.referenceId,
    amount,
    openingBalance,
    closingBalance,
    note: payload.note,
    lockedUntil: payload.lockedUntil ?? null,
  });

  await client.query(
    "update wallets set current_balance = $2, updated_at = now() where id = $1",
    [wallet.id, closingBalance]
  );

  return { walletId: wallet.id, balance: closingBalance, transaction };
}

export async function debitWallet(client, payload) {
  const wallet = await getWalletForUpdate(client, payload.userId);
  const amount = roundMoney(payload.amount);
  const openingBalance = roundMoney(wallet.current_balance);
  const closingBalance = roundMoney(openingBalance - amount);

  if (payload.transactionType === WALLET_TRANSACTION_TYPE.WITHDRAWAL) {
    const locked = await getLockedBalance(client, payload.userId);
    const available = roundMoney(openingBalance - locked);
    assertCondition(
      available >= amount,
      locked > 0
        ? `₹${locked.toLocaleString("en-IN")} of your balance is held in escrow for the 7-day return window. Available for withdrawal: ₹${available.toLocaleString("en-IN")}.`
        : "Insufficient wallet balance.",
      409,
      "WALLET_INSUFFICIENT_BALANCE"
    );
  } else {
    assertCondition(
      closingBalance >= 0,
      "Insufficient wallet balance.",
      409,
      "WALLET_INSUFFICIENT_BALANCE"
    );
  }

  const transaction = await insertWalletTransaction(client, {
    walletId: wallet.id,
    userId: payload.userId,
    direction: WALLET_DIRECTION.DEBIT,
    transactionType: payload.transactionType,
    referenceType: payload.referenceType,
    referenceId: payload.referenceId,
    amount,
    openingBalance,
    closingBalance,
    note: payload.note,
  });

  await client.query(
    "update wallets set current_balance = $2, updated_at = now() where id = $1",
    [wallet.id, closingBalance]
  );

  return { walletId: wallet.id, balance: closingBalance, transaction };
}

export async function createWalletTopup(client, payload) {
  const payment = await createPaymentRecord(client, {
    userId: payload.userId,
    paymentPurpose: PAYMENT_PURPOSE.WALLET_TOPUP,
    gatewayProvider: payload.gatewayProvider ?? "manual",
    amount: payload.amount,
    taxAmount: 0,
    totalAmount: payload.amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType: "wallet",
    metadataJson: { note: payload.note ?? null },
  });

  const walletCredit = await creditWallet(client, {
    userId: payload.userId,
    amount: payload.amount,
    transactionType: WALLET_TRANSACTION_TYPE.TOPUP,
    referenceType: "payment",
    referenceId: payment.id,
    note: payload.note ?? "Wallet top-up",
  });

  return { payment, walletCredit };
}

export async function refundToWallet(client, payload) {
  const wallet = await getWalletForUpdate(client, payload.userId);
  const referenceType = payload.referenceType ?? null;
  const referenceId = payload.referenceId ?? null;
  if (referenceType && referenceId) {
    const existing = await client.query(
      `select * from payments
       where user_id = $1 and payment_purpose = $2 and gateway_provider = 'wallet'
         and reference_type = $3 and reference_id = $4 and status = $5
       order by created_at asc limit 1`,
      [payload.userId, PAYMENT_PURPOSE.WALLET_REFUND, referenceType, referenceId, PAYMENT_STATUS.PAID],
    );
    if (existing.rowCount) {
      assertCondition(
        roundMoney(existing.rows[0].total_amount) === roundMoney(payload.amount),
        "A refund with this reference was already recorded for a different amount.",
        409,
        "REFUND_REFERENCE_CONFLICT",
      );
      return {
        payment: existing.rows[0],
        walletCredit: {
          walletId: wallet.id,
          balance: roundMoney(wallet.current_balance),
          duplicate: true,
        },
      };
    }
  }

  const payment = await createPaymentRecord(client, {
    orderId: payload.orderId ?? null,
    userId: payload.userId,
    storeId: payload.storeId ?? null,
    paymentPurpose: PAYMENT_PURPOSE.WALLET_REFUND,
    gatewayProvider: "wallet",
    amount: payload.amount,
    taxAmount: 0,
    totalAmount: payload.amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType,
    referenceId,
    metadataJson: { note: payload.note ?? null },
  });

  const walletCredit = await creditWallet(client, {
    userId: payload.userId,
    amount: payload.amount,
    transactionType: WALLET_TRANSACTION_TYPE.REFUND,
    referenceType: "payment",
    referenceId: payment.id,
    note: payload.note ?? "Refund credited to wallet",
  });

  return { payment, walletCredit };
}
