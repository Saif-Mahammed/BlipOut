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
import { proofUpload } from "../middleware/upload.js";
import { requireAuth } from "../middleware/auth.js";
import { query } from "../db/pool.js";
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

export default router;
