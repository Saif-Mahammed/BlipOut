import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  createOrder,
  getOrderDetails,
  getOrders,
  patchOrderStatus,
  postOrderComment,
  uploadOrderProof,
} from "../controllers/order-controller.js";
import { proofUpload, provisionUpload } from "../middleware/upload.js";
import { requireAuth } from "../middleware/auth.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import {
  addOrderCommentSchema,
  addOrderProofSchema,
  placeOrderSchema,
  updateOrderStatusSchema,
} from "../validators/order.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/", asyncHandler(getOrders));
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
  validate({ body: updateOrderStatusSchema }),
  asyncHandler(patchOrderStatus)
);
router.post(
  "/:orderId/proofs",
  proofUpload.single("file"),
  validate({ body: addOrderProofSchema }),
  asyncHandler(uploadOrderProof)
);

router.post(
  "/:orderId/pickup-photo",
  requireAuth,
  proofUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/order-proofs/${req.file.filename}`;
    await query(
      `update orders
       set pickup_photo_url=$1, pickup_photo_at=now(), status='out_for_delivery'
       where id=$2 and delivery_partner_id in (select id from delivery_partners where user_id=$3)`,
      [url, req.params.orderId, req.auth.profile.id],
    );
    return res.json({ success: true, data: { photoUrl: url } });
  }),
);

router.post(
  "/:orderId/dropoff-photo",
  requireAuth,
  proofUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/order-proofs/${req.file.filename}`;
    await query(
      `update orders
       set dropoff_photo_url=$1, dropoff_photo_at=now(), status='delivered', delivered_at=now()
       where id=$2 and delivery_partner_id in (select id from delivery_partners where user_id=$3)`,
      [url, req.params.orderId, req.auth.profile.id],
    );
    return res.json({ success: true, data: { photoUrl: url } });
  }),
);

router.post(
  "/:orderId/proof-of-provision/pickup",
  requireAuth,
  (req, res, next) => {
    req.proofKind = "pickup";
    next();
  },
  provisionUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/proofs-of-provision/${req.params.orderId}/${req.file.filename}`;
    await query(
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
    return res.status(201).json({ success: true, data: { proofUrl: url } });
  }),
);

router.post(
  "/:orderId/proof-of-provision/delivery",
  requireAuth,
  (req, res, next) => {
    req.proofKind = "delivery";
    next();
  },
  provisionUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
    const url = `/uploads/proofs-of-provision/${req.params.orderId}/${req.file.filename}`;
    await query(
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
    return res.status(201).json({ success: true, data: { proofUrl: url } });
  }),
);

export default router;
