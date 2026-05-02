import { withTransaction } from "../db/transaction.js";
import { env } from "../config/env.js";
import {
  createWalletTopup,
  getWalletSummary,
} from "../services/wallet-service.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";
import { AppError } from "../utils/app-error.js";

export async function getWallet(req, res) {
  const data = await withTransaction((client) =>
    getWalletSummary(client, req.auth.profile.id)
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
