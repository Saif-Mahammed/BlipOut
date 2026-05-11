import { withTransaction } from "../db/transaction.js";
import {
  addFavorite,
  createReview,
  createDeliveryPartnerReview,
  listFavorites,
  listReviews,
  removeFavorite,
} from "../services/engagement-service.js";

export async function getFavorites(req, res) {
  const data = await withTransaction((client) =>
    listFavorites(client, req.auth.profile.id)
  );

  res.json({ success: true, data });
}

export async function createFavorite(req, res) {
  const data = await withTransaction((client) =>
    addFavorite(client, {
      actor: req.auth,
      input: req.body,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function deleteFavorite(req, res) {
  const data = await withTransaction((client) =>
    removeFavorite(client, {
      actor: req.auth,
      favoriteId: req.params.favoriteId,
    })
  );

  res.json({ success: true, data });
}

export async function getReviews(req, res) {
  const data = await withTransaction((client) =>
    listReviews(client, {
      storeId: req.query.storeId,
      productId: req.query.productId,
      deliveryPartnerId: req.query.deliveryPartnerId,
      vendorUserId: req.query.vendorUserId,
    })
  );

  res.json({ success: true, data });
}

export async function createNewReview(req, res) {
  const photoUrl = req.file ? `/uploads/review-photos/${req.file.filename}` : null;
  const data = await withTransaction((client) =>
    createReview(client, {
      actor: req.auth,
      input: { ...req.body, photoUrl },
    })
  );

  res.status(201).json({ success: true, data });
}

export async function createNewDeliveryPartnerReview(req, res) {
  const data = await withTransaction((client) =>
    createDeliveryPartnerReview(client, {
      actor: req.auth,
      input: req.body,
    })
  );

  res.status(201).json({ success: true, data });
}
