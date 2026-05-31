import { withTransaction } from "../db/transaction.js";
import { getActiveCart, replaceActiveCart } from "../services/cart-service.js";

export async function getCart(req, res) {
  const data = await withTransaction((client) => getActiveCart(client, { actor: req.auth }));
  res.json({ success: true, data });
}

export async function putCart(req, res) {
  const data = await withTransaction((client) =>
    replaceActiveCart(client, {
      actor: req.auth,
      items: Array.isArray(req.body?.items) ? req.body.items : [],
    }),
  );
  res.json({ success: true, data });
}
