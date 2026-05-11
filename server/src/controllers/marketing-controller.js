import {
  createCouponForAdmin,
  getCustomerSpendingAnalytics,
  getStoreAnalytics,
  listCouponsForAdmin,
  listFlashDeals,
  lookupProductByBarcode,
} from "../services/marketing-service.js";

export async function getFlashDeals(req, res) {
  const data = await listFlashDeals();
  res.json({ success: true, data });
}

export async function getBarcodeProducts(req, res) {
  const data = await lookupProductByBarcode(req.params.code);
  res.json({ success: true, data });
}

export async function listAdminCoupons(req, res) {
  const data = await listCouponsForAdmin();
  res.json({ success: true, data });
}

export async function createAdminCoupon(req, res) {
  const data = await createCouponForAdmin(req.body || {});
  res.status(201).json({ success: true, data });
}

export async function getMySpendingAnalytics(req, res) {
  const data = await getCustomerSpendingAnalytics(req.auth.profile.id);
  res.json({ success: true, data });
}

export async function getMyStoreAnalytics(req, res) {
  const data = await getStoreAnalytics(req.auth, req.params.storeId);
  res.json({ success: true, data });
}
