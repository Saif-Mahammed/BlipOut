import { withTransaction } from "../db/transaction.js";
import { getLoyaltyAccount, getOrCreateReferralCode } from "../services/loyalty-service.js";

export async function getMyLoyalty(req, res) {
  const data = await withTransaction((client) => getLoyaltyAccount(client, { actor: req.auth }));
  res.json({ success: true, data });
}

export async function getMyReferral(req, res) {
  const data = await withTransaction((client) => getOrCreateReferralCode(client, { actor: req.auth }));
  res.json({ success: true, data });
}
