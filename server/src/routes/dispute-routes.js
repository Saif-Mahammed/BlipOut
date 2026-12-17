import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  closeDispute,
  getDisputeDetails,
  getDisputes,
  openDispute,
  postDisputeAiCallTurn,
  postDisputeAiQuestions,
  postDisputeAiTts,
  postDisputeEvidence,
  postDisputeMessage,
  postSellerResolveDispute,
} from "../controllers/dispute-controller.js";
import { disputeEvidenceUpload } from "../middleware/upload.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import {
  createDisputeSchema,
  disputeMessageSchema,
  resolveDisputeSchema,
  sellerResolveDisputeSchema,
} from "../validators/dispute.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.post("/evidence", ...disputeEvidenceUpload, asyncHandler(postDisputeEvidence));
router.post("/ai-questions", asyncHandler(postDisputeAiQuestions));
router.post("/ai-tts", asyncHandler(postDisputeAiTts));
router.get("/", asyncHandler(getDisputes));
router.get("/:disputeId", asyncHandler(getDisputeDetails));
router.post("/", validate({ body: createDisputeSchema }), asyncHandler(openDispute));
router.post("/:disputeId/ai-call", asyncHandler(postDisputeAiCallTurn));
router.post(
  "/:disputeId/seller-resolve",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: sellerResolveDisputeSchema }),
  asyncHandler(postSellerResolveDispute),
);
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
