import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  createOrder,
  getOrderInvoice,
  getOrderDetails,
  getOrders,
  patchOrderStatus,
  postOrderComment,
  previewOrderTotals,
  reorderOrder,
  uploadOrderProof,
} from "../controllers/order-controller.js";
import { proofUpload } from "../middleware/upload.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { requireRole } from "../middleware/require-role.js";
import { AppError } from "../utils/app-error.js";
import { validate } from "../middleware/validate.js";
import {
  addOrderCommentSchema,
  addOrderProofSchema,
  placeOrderSchema,
  updateOrderStatusSchema,
} from "../validators/order.js";
import { ROLES } from "../config/constants.js";
import { validateCoupon } from "../services/coupon-service.js";
import { createMultiStoreWalletOrders } from "../services/multi-store-checkout-service.js";

const router = Router();

router.get("/", asyncHandler(getOrders));
router.post("/checkout", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const checkout = await createMultiStoreWalletOrders({
    actor: req.auth,
    body: req.body,
    idempotencyKey: req.get("Idempotency-Key"),
  });
  res.status(checkout.duplicate ? 200 : 201).json({ success: true, data: checkout });
}));
router.post("/apply-coupon", asyncHandler(async (req, res) => {
  const data = await validateCoupon({
    code: req.body?.code,
    cartTotal: req.body?.cartTotal,
    storeId: req.body?.storeId,
    userId: req.auth.profile.id,
  });
  res.json({ success: true, data });
}));
router.post("/validate-coupon", asyncHandler(async (req, res) => {
  const data = await validateCoupon({
    code: req.body?.code,
    cartTotal: req.body?.cartTotal,
    storeId: req.body?.storeId,
    userId: req.auth.profile.id,
  });
  res.json({ success: true, data });
}));
router.post(
  "/preview",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  validate({ body: placeOrderSchema }),
  asyncHandler(previewOrderTotals),
);
router.get("/:orderId/invoice", asyncHandler(getOrderInvoice));
router.post(
  "/:orderId/reorder",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  asyncHandler(reorderOrder),
);
router.get("/:orderId", asyncHandler(getOrderDetails));
router.get("/:orderId/tracking", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `
      select
        o.id,
        o.order_number,
        o.status,
        o.created_at,
        o.updated_at,
        o.delivered_at,
        dp.user_id as delivery_partner_user_id,
        p.full_name as delivery_partner_name,
        p.phone as delivery_partner_phone
      from orders o
      left join delivery_partners dp on dp.id=o.delivery_partner_id
      left join profiles p on p.id=dp.user_id
      where o.id=$1
        and (o.user_id=$2 or $3::boolean)
    `,
    [req.params.orderId, req.auth.profile.id, req.auth.profile.default_role === ROLES.ADMIN],
  );
  const order = rows[0] || null;
  if (order?.delivery_partner_phone) {
    const phone = String(order.delivery_partner_phone);
    order.delivery_partner_phone = phone.length > 4 ? `••••••${phone.slice(-4)}` : phone;
  }
  res.json({ success: true, data: order });
}));
router.get("/:orderId/partner-location", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `
      select o.delivery_partner_id
      from orders o
      where o.id=$1
        and (o.user_id=$2 or $3::boolean)
    `,
    [req.params.orderId, req.auth.profile.id, req.auth.profile.default_role === ROLES.ADMIN],
  );
  if (!rows[0]?.delivery_partner_id) return res.json({ success: true, data: null });
  const redis = await ensureRedisConnection();
  if (!redis) return res.json({ success: true, data: null });
  const raw = await redis.get(`partner_location:${rows[0].delivery_partner_id}`);
  res.json({ success: true, data: raw ? JSON.parse(raw) : null });
}));
router.post(
  "/",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  validate({ body: placeOrderSchema }),
  asyncHandler(createOrder)
);
router.post(
  "/:orderId/comments",
  validate({ body: addOrderCommentSchema }),
  asyncHandler(postOrderComment)
);
router.patch(
  "/:orderId/status",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: updateOrderStatusSchema }),
  asyncHandler(patchOrderStatus)
);
router.post(
  "/:orderId/proofs",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  proofUpload.single("file"),
  validate({ body: addOrderProofSchema }),
  asyncHandler(uploadOrderProof)
);

// Customer: raise a return request (within 7 working days of delivery, non-grocery)
router.post(
  "/:orderId/return-request",
  requireRole(ROLES.CUSTOMER),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params;
    const reason = String(req.body?.reason || "").trim();
    const details = String(req.body?.details || "").trim();

    if (!reason) throw new AppError("Please select a reason for the return.", 400, "RETURN_REASON_REQUIRED");

    const orderResult = await query(
      `select o.id, o.status, o.delivered_at, o.store_id, o.grand_total,
              o.user_id as customer_user_id
       from orders o
       where o.id = $1 and o.user_id = $2 and o.deleted_at is null`,
      [orderId, req.auth.profile.id]
    );

    if (!orderResult.rowCount) throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    const order = orderResult.rows[0];

    if (order.status !== "delivered") {
      throw new AppError("Return requests can only be raised on delivered orders.", 400, "ORDER_NOT_DELIVERED");
    }

    if (!order.delivered_at) {
      throw new AppError("Delivery date not recorded for this order.", 400, "DELIVERY_DATE_MISSING");
    }

    // Check 7 working days window
    const deliveredAt = new Date(order.delivered_at);
    let workingDaysPassed = 0;
    const now = new Date();
    const check = new Date(deliveredAt);
    while (check < now) {
      check.setDate(check.getDate() + 1);
      if (check.getDay() !== 0) workingDaysPassed++;
    }
    if (workingDaysPassed > 7) {
      throw new AppError("The 7 working day return window for this order has closed.", 400, "RETURN_WINDOW_CLOSED");
    }

    const existing = await query(
      "select id from return_requests where order_id = $1",
      [orderId]
    );
    if (existing.rowCount) throw new AppError("A return request already exists for this order.", 409, "RETURN_REQUEST_EXISTS");

    const result = await query(
      `insert into return_requests (order_id, customer_user_id, store_id, reason, details, refund_amount)
       values ($1, $2, $3, $4, $5, $6)
       returning id, status, created_at`,
      [orderId, req.auth.profile.id, order.store_id, reason, details || null, order.grand_total]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  })
);

// Customer: check return request status for an order
router.get(
  "/:orderId/return-request",
  requireRole(ROLES.CUSTOMER),
  asyncHandler(async (req, res) => {
    const result = await query(
      `select rr.id, rr.reason, rr.details, rr.status, rr.admin_note, rr.refund_amount, rr.created_at, rr.processed_at
       from return_requests rr
       join orders o on o.id = rr.order_id
       where rr.order_id = $1 and o.user_id = $2`,
      [req.params.orderId, req.auth.profile.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  })
);

export default router;
