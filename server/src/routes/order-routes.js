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

export default router;
