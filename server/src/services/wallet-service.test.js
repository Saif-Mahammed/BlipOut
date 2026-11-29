import { expect, test } from "@jest/globals";
import { creditWallet, debitWallet, roundMoney } from "./wallet-service.js";

function createWalletClient({ balance = 0 } = {}) {
  const queries = [];

  return {
    queries,
    async query(sql, params = []) {
      queries.push({ sql, params });

      if (sql.includes("from wallets") && sql.includes("for update")) {
        return {
          rowCount: 1,
          rows: [
            {
              id: "wallet_1",
              user_id: params[0],
              current_balance: balance,
              status: "active",
            },
          ],
        };
      }

      if (sql.includes("insert into wallets")) {
        return { rowCount: 1, rows: [] };
      }

      if (sql.includes("update wallets set current_balance")) {
        return { rowCount: 1, rows: [] };
      }

      if (sql.includes("insert into wallet_transactions")) {
        const [
          walletId,
          userId,
          direction,
          transactionType,
          referenceType,
          referenceId,
          amount,
          openingBalance,
          closingBalance,
          status,
          note,
        ] = params;

        return {
          rowCount: 1,
          rows: [
            {
              id: "txn_1",
              wallet_id: walletId,
              user_id: userId,
              direction,
              transaction_type: transactionType,
              reference_type: referenceType,
              reference_id: referenceId,
              amount,
              opening_balance: openingBalance,
              closing_balance: closingBalance,
              status,
              note,
            },
          ],
        };
      }

      throw new Error(`Unexpected query: ${sql}`);
    },
  };
}

test("creditWallet computes opening and closing balances", async () => {
  const client = createWalletClient({ balance: 125.25 });

  const result = await creditWallet(client, {
    userId: "user_1",
    amount: 74.75,
    transactionType: "cashback",
    note: "Unit credit",
  });

  expect(result.balance).toBe(200);
  expect(result.transaction.opening_balance).toBe(125.25);
  expect(result.transaction.closing_balance).toBe(200);
  expect(result.transaction.amount).toBe(74.75);
});

test("debitWallet throws WALLET_INSUFFICIENT_BALANCE when balance would go negative", async () => {
  const client = createWalletClient({ balance: 50 });

  await expect(
    debitWallet(client, {
      userId: "user_1",
      amount: 50.01,
      transactionType: "payment",
    }),
  ).rejects.toMatchObject({
    code: "WALLET_INSUFFICIENT_BALANCE",
    statusCode: 409,
  });
});

test("debitWallet allows a debit exactly equal to balance", async () => {
  const client = createWalletClient({ balance: 75 });

  const result = await debitWallet(client, {
    userId: "user_1",
    amount: 75,
    transactionType: "payment",
  });

  expect(result.balance).toBe(0);
  expect(result.transaction.opening_balance).toBe(75);
  expect(result.transaction.closing_balance).toBe(0);
});

test("roundMoney handles floating-point edge cases", () => {
  expect(roundMoney(0.1 + 0.2)).toBe(0.3);
});

test("creditWallet blocks topups above the wallet balance cap", async () => {
  const client = createWalletClient({ balance: 9999 });

  await expect(
    creditWallet(client, {
      userId: "user_1",
      amount: 2,
      transactionType: "topup",
    }),
  ).rejects.toMatchObject({
    code: "WALLET_BALANCE_CAP_EXCEEDED",
    statusCode: 400,
  });
});
