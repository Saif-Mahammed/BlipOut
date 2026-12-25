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
  postVerifyDeliveryOtp,
} from "../controllers/order-controller.js";
import { proofUpload, provisionUpload } from "../middleware/upload.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { AppError } from "../utils/app-error.js";
import { assertAssignedDeliveryOrder, assignStoreDeliveryPartner } from "../services/delivery-partner-service.js";
import { updateOrderStatus } from "../services/order-service.js";
import { getDeliveryTracking, recordDeliveryLocation } from "../services/delivery-tracking-service.js";
import { validate } from "../middleware/validate.js";
import {
  addOrderCommentSchema,
  addOrderProofSchema,
  placeOrderSchema,
  updateOrderStatusSchema,
  deliveryOtpSchema,
} from "../validators/order.js";
import { ROLES } from "../config/constants.js";
import { sendNotification } from "../services/notification-service.js";
import { validateCoupon } from "../services/coupon-service.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";
import { createMultiStoreWalletOrders } from "../services/multi-store-checkout-service.js";
import { postOrderTicket } from "../controllers/order-ticket-controller.js";

const router = Router();

router.use((req, res, next) => {
  if (req.auth?.profile?.default_role === ROLES.THELA_VENDOR) {
    next(new AppError("Thela accounts use reservations instead of order management.", 403, "THELA_ORDERS_DISABLED"));
    return;
  }
  next();
});

router.post("/:orderId/tickets", requireRole(ROLES.CUSTOMER), asyncHandler(postOrderTicket));

router.param("orderId", asyncHandler(async (req, res, next) => {
  if (req.auth?.profile?.default_role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.orderId)) {
      throw new AppError("Invalid order ID.", 400, "INVALID_ORDER_ID");
    }
    req.deliveryOrder = await assertAssignedDeliveryOrder({ query }, { userId: req.auth.profile.id, orderId: req.params.orderId });
    if (req.method !== "GET" && /photo|proof/.test(req.path)
      && !["ready_for_pickup", "store_handoff", "out_for_delivery"].includes(req.deliveryOrder.status)) {
      throw new AppError("Proofs can only be added to an active delivery.", 409, "DELIVERY_NOT_READY");
    }
  }
  next();
}));

router.get("/", requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN), asyncHandler(getOrders));
router.post("/checkout", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const checkout = await createMultiStoreWalletOrders({
    actor: req.auth,
    body: req.body,
    idempotencyKey: req.get("Idempotency-Key"),
  });
  res.status(checkout.duplicate ? 200 : 201).json({ success: true, data: checkout });
}));
router.post(
  "/:orderId/verify-delivery-otp",
  requireRole(ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN),
  createRateLimiter({ prefix: "delivery-otp-verify", max: 10, windowMs: 15 * 60 * 1000, keyBy: "user", requireRedis: process.env.NODE_ENV === "production" }),
  validate({ body: deliveryOtpSchema }),
  asyncHandler(postVerifyDeliveryOtp),
);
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
router.get("/:orderId/invoice", requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getOrderInvoice));
router.post(
  "/:orderId/reorder",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  asyncHandler(reorderOrder),
);
router.get("/:orderId", requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN), asyncHandler(getOrderDetails));
router.get("/:orderId/tracking", requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const data = await getDeliveryTracking({ query }, { actor: req.auth, orderId: req.params.orderId });
  res.json({ success: true, data });
}));
router.post("/:orderId/partner-location", requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  createRateLimiter({ prefix: "delivery-location", max: 30, windowMs: 60000, keyBy: "user", requireRedis: process.env.NODE_ENV === "production" }),
  asyncHandler(async (req, res) => {
    const data = await withTransaction((client) => recordDeliveryLocation(client, { actor: req.auth,
      orderId: req.params.orderId, latitude: req.body?.lat, longitude: req.body?.lng }));
    res.json({ success: true, data });
  }));
router.delete("/:orderId/partner-location", requireRole(ROLES.LOCAL_MOBILITY_PROVIDER), asyncHandler(async (req, res) => {
  const data = await withTransaction((client) => recordDeliveryLocation(client, { actor: req.auth, orderId: req.params.orderId, clear: true }));
  res.json({ success: true, data });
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
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN),
  validate({ body: updateOrderStatusSchema }),
  asyncHandler(patchOrderStatus)
);
router.post(
  "/:orderId/proofs",
  requireRole(ROLES.STORE_OWNER, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN),
  proofUpload.single("file"),
  validate({ body: addOrderProofSchema }),
  asyncHandler(uploadOrderProof)
);

router.post(
  "/:orderId/pickup-photo",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  proofUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/order-proofs/${req.file.filename}`;
    const data = await withTransaction(async (client) => {
      const partnerResult = await client.query(
        `select id from delivery_partners where user_id = $1 and status = 'approved'`,
        [req.auth.profile.id],
      );
      if (!partnerResult.rowCount) {
        throw new AppError(
          "Your delivery partner account is not active. Contact admin.",
          403,
          "DELIVERY_PARTNER_NOT_APPROVED",
        );
      }
      const partnerId = partnerResult.rows[0].id;
      await assertNotBlocklisted("DELIVERY_PARTNER", partnerId);
      const orderResult = await client.query(
        `
          select o.id, o.status, o.delivery_partner_id, $2::uuid as partner_id
          from orders o
          where o.id=$1
            and (
              o.delivery_partner_id=$2
              and o.fulfillment_type='store_delivery'
              and o.deleted_at is null
              and o.status in ('ready_for_pickup','store_handoff','out_for_delivery')
            )
          for update
        `,
        [req.params.orderId, partnerId],
      );

      if (!orderResult.rowCount) {
        throw new AppError("Order not found for this delivery partner.", 404, "ORDER_NOT_ASSIGNED");
      }

      if (orderResult.rows[0].status === "delivered") {
        throw new AppError("This delivery is already completed.", 409, "ORDER_ALREADY_DELIVERED");
      }

      await updateOrderStatus(client, { actor: req.auth, orderId: req.params.orderId, status: "out_for_delivery" });
      await client.query(
        `update orders set pickup_photo_url=$1,pickup_photo_at=now(),
          pickup_proof_url=coalesce(pickup_proof_url,$1),pickup_proof_uploaded_at=coalesce(pickup_proof_uploaded_at,now()),updated_at=now()
         where id=$2 and delivery_partner_id=$3`, [url, req.params.orderId, partnerId],
      );
      await client.query(
        `
          insert into order_status_history (order_id, status, note, changed_by)
          values ($1, 'out_for_delivery', $2, $3)
        `,
        [
          req.params.orderId,
          orderResult.rows[0].delivery_partner_id
            ? "Delivery partner uploaded pickup proof."
            : "Delivery partner claimed pickup and uploaded pickup proof.",
          req.auth.profile.id,
        ],
      );
      await client.query(
        `
          insert into order_proofs (
            order_id,
            proof_type,
            uploaded_by_user_id,
            delivery_partner_id,
            file_url,
            mime_type,
            captured_at,
            note,
            metadata_json
          )
          select $1, 'pickup_photo', $2, $3, $4, $5, now(), $6, $7::jsonb
          where not exists (
            select 1 from order_proofs where order_id=$1 and proof_type='pickup_photo'
          )
        `,
        [
          req.params.orderId,
          req.auth.profile.id,
          partnerId,
          url,
          req.file.mimetype,
          "Pickup Proof of Provision captured by delivery partner.",
          JSON.stringify({ source: "pickup-photo-endpoint", size: req.file.size }),
        ],
      );
      return { photoUrl: url };
    });
    return res.json({ success: true, data });
  }),
);

router.post(
  "/:orderId/dropoff-photo",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  proofUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/order-proofs/${req.file.filename}`;
    const data = await withTransaction(async (client) => {
      const orderResult = await client.query(
        `
          select
            o.id,
            o.status,
            o.pickup_proof_url,
            o.pickup_photo_url,
            dp.id as partner_id
          from orders o
          join delivery_partners dp on dp.id=o.delivery_partner_id
          where o.id=$1
            and dp.user_id=$2
          for update of o
        `,
        [req.params.orderId, req.auth.profile.id],
      );

      if (!orderResult.rowCount) {
        throw new AppError("Order not found for this delivery partner.", 404, "ORDER_NOT_ASSIGNED");
      }

      if (orderResult.rows[0].status === "delivered") {
        throw new AppError("This delivery is already completed.", 409, "ORDER_ALREADY_DELIVERED");
      }

      if (!orderResult.rows[0].pickup_proof_url && !orderResult.rows[0].pickup_photo_url) {
        throw new AppError(
          "Pickup proof is required before delivery completion.",
          409,
          "PICKUP_PROOF_REQUIRED",
        );
      }

      await client.query(
        `update orders
         set dropoff_photo_url=$1,
             dropoff_photo_at=now(),
             delivery_proof_url=coalesce(delivery_proof_url,$1),
             delivery_proof_uploaded_at=coalesce(delivery_proof_uploaded_at,now()),
             updated_at=now()
         where id=$2 and delivery_partner_id in (select id from delivery_partners where user_id=$3)`,
        [url, req.params.orderId, req.auth.profile.id],
      );
      await client.query(
        `
          insert into order_proofs (
            order_id,
            proof_type,
            uploaded_by_user_id,
            delivery_partner_id,
            file_url,
            mime_type,
            captured_at,
            note,
            metadata_json
          )
          select $1, 'handover_photo', $2, $3, $4, $5, now(), $6, $7::jsonb
          where not exists (
            select 1 from order_proofs where order_id=$1 and proof_type='handover_photo'
          )
        `,
        [
          req.params.orderId,
          req.auth.profile.id,
          orderResult.rows[0].partner_id,
          url,
          req.file.mimetype,
          "Delivery Proof of Provision captured by delivery partner.",
          JSON.stringify({ source: "dropoff-photo-endpoint", size: req.file.size }),
        ],
      );
      return { photoUrl: url };
    });
    return res.json({ success: true, data });
  }),
);

router.post(
  "/:orderId/proof-of-provision/pickup",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  (req, res, next) => {
    req.proofKind = "pickup";
    next();
  },
  provisionUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/proofs-of-provision/${req.params.orderId}/${req.file.filename}`;
    const result = await query(
      `
        update orders
        set pickup_proof_url=$1,
            pickup_proof_uploaded_at=now(),
            pickup_photo_url=coalesce(pickup_photo_url,$1),
            pickup_photo_at=coalesce(pickup_photo_at,now()),
            updated_at=now()
        where id=$2
          and delivery_partner_id in (select id from delivery_partners where user_id=$3)
      `,
      [url, req.params.orderId, req.auth.profile.id],
    );
    if (!result.rowCount) {
      throw new AppError("Order not found for this delivery partner.", 404, "ORDER_NOT_ASSIGNED");
    }
    return res.status(201).json({ success: true, data: { proofUrl: url } });
  }),
);

router.post(
  "/:orderId/proof-of-provision/delivery",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  (req, res, next) => {
    req.proofKind = "delivery";
    next();
  },
  provisionUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/proofs-of-provision/${req.params.orderId}/${req.file.filename}`;
    const result = await query(
      `
        update orders
        set delivery_proof_url=$1,
            delivery_proof_uploaded_at=now(),
            dropoff_photo_url=coalesce(dropoff_photo_url,$1),
            dropoff_photo_at=coalesce(dropoff_photo_at,now()),
            updated_at=now()
        where id=$2
          and delivery_partner_id in (select id from delivery_partners where user_id=$3)
      `,
      [url, req.params.orderId, req.auth.profile.id],
    );
    if (!result.rowCount) {
      throw new AppError("Order not found for this delivery partner.", 404, "ORDER_NOT_ASSIGNED");
    }
    return res.status(201).json({ success: true, data: { proofUrl: url } });
  }),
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

// Store owner or admin: assign a store delivery partner to an order
router.post(
  "/:orderId/assign-partner",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const partnerId = String(req.body?.partnerId || "").trim();
    if (!partnerId) throw new AppError("partnerId is required.", 400, "VALIDATION_ERROR");

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partnerId)) {
      throw new AppError("Choose a valid delivery partner.", 400, "VALIDATION_ERROR");
    }
    const { order, partner } = await withTransaction((client) => assignStoreDeliveryPartner(client, {
      actor: req.auth, orderId: req.params.orderId, partnerId,
    }));
    await sendNotification("DELIVERY_PARTNER", partner.user_id, {
      title: "New delivery assigned",
      body: `Order #${order.order_number} has been assigned to you.`,
      type: "delivery_assigned",
      data: { event: "delivery_assigned", orderId: order.id, orderNumber: order.order_number },
    }).catch(() => null);

    res.json({ success: true, data: order, partnerName: partner.full_name });
  }),
);

export default router;
