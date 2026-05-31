import { withTransaction } from "../db/transaction.js";
import { listPublicCategories } from "../services/category-service.js";

export async function getPublicCategories(req, res) {
  const data = await withTransaction((client) => listPublicCategories(client));
  res.json({ success: true, data });
}
