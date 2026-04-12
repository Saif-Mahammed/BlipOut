import { withTransaction } from "../db/transaction.js";
import {
  createWalletTopup,
  getWalletSummary,
} from "../services/wallet-service.js";

export async function getWallet(req, res) {
  const data = await withTransaction((client) =>
    getWalletSummary(client, req.auth.profile.id)
  );

  res.json({ success: true, data });
}

export async function topupWallet(req, res) {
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
