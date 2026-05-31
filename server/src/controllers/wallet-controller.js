import { withTransaction } from "../db/transaction.js";
import { env } from "../config/env.js";
import {
  createWalletTopup,
  getWalletSummary,
  getWalletTransactions as getWalletTransactionsSummary,
} from "../services/wallet-service.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";
import { AppError } from "../utils/app-error.js";

function parseWalletPagination(query) {
  const requestedLimit = Number.parseInt(query.limit, 10);
  const requestedOffset = Number.parseInt(query.offset, 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 100)
    : 50;
  const offset = Number.isFinite(requestedOffset) && requestedOffset > 0
    ? requestedOffset
    : 0;

  return { limit, offset };
}

export async function getWallet(req, res) {
  const pagination = parseWalletPagination(req.query);
  const data = await withTransaction((client) =>
    getWalletSummary(client, req.auth.profile.id, pagination)
  );

  res.json({ success: true, data });
}

export async function getWalletTransactions(req, res) {
  const pagination = parseWalletPagination({
    limit: req.query.limit ?? "20",
    offset: req.query.offset ?? "0",
  });
  const data = await withTransaction((client) =>
    getWalletTransactionsSummary(client, req.auth.profile.id, pagination)
  );

  res.json({ success: true, data });
}

export async function topupWallet(req, res) {
  await assertNotBlocklisted("USER", req.auth.profile.id);

  if (!env.enableDevAuthBypass) {
    throw new AppError(
      "Direct wallet credits are disabled outside local development.",
      403,
      "WALLET_TOPUP_DISABLED",
    );
  }

  const data = await withTransaction((client) =>
    createWalletTopup(client, {
      userId: req.auth.profile.id,
      amount: req.body.amount,
      gatewayProvider: req.body.gatewayProvider,
      note: req.body.note,
    })
  );

  res.status(201).json({ success: true, data });
}
