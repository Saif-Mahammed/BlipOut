import { withTransaction } from "../db/transaction.js";
import { createBackInStockAlert } from "../services/alert-service.js";

export async function createNotifyMeAlert(req, res) {
  const data = await withTransaction((client) =>
    createBackInStockAlert(client, { actor: req.auth, input: req.body || {} }),
  );
  res.status(201).json({ success: true, data });
}
