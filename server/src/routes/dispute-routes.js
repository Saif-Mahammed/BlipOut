import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  closeDispute,
  getDisputeDetails,
  getDisputes,
  openDispute,
  postDisputeMessage,
} from "../controllers/dispute-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import {
  createDisputeSchema,
  disputeMessageSchema,
  resolveDisputeSchema,
} from "../validators/dispute.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/", asyncHandler(getDisputes));
router.get("/:disputeId", asyncHandler(getDisputeDetails));
router.post("/", validate({ body: createDisputeSchema }), asyncHandler(openDispute));
router.post(
  "/:disputeId/messages",
  validate({ body: disputeMessageSchema }),
  asyncHandler(postDisputeMessage)
);
router.post(
  "/:disputeId/resolve",
  requireRole(ROLES.ADMIN),
  validate({ body: resolveDisputeSchema }),
  asyncHandler(closeDispute)
);

export default router;
