import { withTransaction } from "../db/transaction.js";
import {
  activateProductBoost,
  createProduct,
  listPublicProducts,
  payProductListingFee,
} from "../services/product-service.js";

export async function createStoreProduct(req, res) {
  const data = await withTransaction((client) =>
    createProduct(client, { actor: req.auth, input: req.body })
  );

  res.status(201).json({ success: true, data });
}

export async function getPublicProducts(req, res) {
  const data = await withTransaction((client) =>
    listPublicProducts(client, {
      storeId: req.query.storeId,
      categoryId: req.query.categoryId,
    })
  );

  res.json({ success: true, data });
}

export async function settleProductListingFee(req, res) {
  const data = await withTransaction((client) =>
    payProductListingFee(client, {
      actor: req.auth,
      productId: req.params.productId,
    })
  );

  res.json({ success: true, data });
}

export async function boostProduct(req, res) {
  const data = await withTransaction((client) =>
    activateProductBoost(client, {
      actor: req.auth,
      productId: req.params.productId,
    })
  );

  res.json({ success: true, data });
}
