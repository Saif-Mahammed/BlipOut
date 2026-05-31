import {
  listWishlistItems,
  removeWishlistItem,
  saveWishlistItem,
} from "../services/wishlist-service.js";

export async function getWishlist(req, res) {
  const data = await listWishlistItems(req.auth.profile.id);
  res.json({ success: true, data });
}

export async function addWishlistProduct(req, res) {
  const data = await saveWishlistItem(req.auth.profile.id, req.params.productId);
  res.status(201).json({ success: true, data });
}

export async function deleteWishlistProduct(req, res) {
  const data = await removeWishlistItem(req.auth.profile.id, req.params.productId);
  res.json({ success: true, data });
}
