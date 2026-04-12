import {
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  WALLET_DIRECTION,
  WALLET_TRANSACTION_TYPE,
} from "../config/constants.js";
import { assertCondition } from "../utils/app-error.js";
import { createPaymentRecord } from "./payment-service.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

async function getWalletForUpdate(client, userId) {
  const existing = await client.query(
    "select * from wallets where user_id = $1 for update",
    [userId]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  const created = await client.query(
    `
      insert into wallets (user_id, current_balance, status)
      values ($1, 0, 'active')
      returning *
    `,
    [userId]
  );

  return created.rows[0];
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
        note
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
    ]
  );

  return result.rows[0];
}

export async function getWalletSummary(client, userId) {
  const wallet = await getWalletForUpdate(client, userId);
  const transactions = await client.query(
    `
      select *
      from wallet_transactions
      where user_id = $1
      order by created_at desc
      limit 50
    `,
    [userId]
  );

  return {
    wallet,
    transactions: transactions.rows,
  };
}

export async function creditWallet(client, payload) {
  const wallet = await getWalletForUpdate(client, payload.userId);
  const amount = roundMoney(payload.amount);
  const openingBalance = roundMoney(wallet.current_balance);
  const closingBalance = roundMoney(openingBalance + amount);

  await client.query(
    "update wallets set current_balance = $2, updated_at = now() where id = $1",
    [wallet.id, closingBalance]
  );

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
  });

  return { walletId: wallet.id, balance: closingBalance, transaction };
}

export async function debitWallet(client, payload) {
  const wallet = await getWalletForUpdate(client, payload.userId);
  const amount = roundMoney(payload.amount);
  const openingBalance = roundMoney(wallet.current_balance);
  const closingBalance = roundMoney(openingBalance - amount);

  assertCondition(
    closingBalance >= 0,
    "Insufficient wallet balance.",
    409,
    "WALLET_INSUFFICIENT_BALANCE"
  );

  await client.query(
    "update wallets set current_balance = $2, updated_at = now() where id = $1",
    [wallet.id, closingBalance]
  );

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
    referenceType: payload.referenceType,
    referenceId: payload.referenceId,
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
