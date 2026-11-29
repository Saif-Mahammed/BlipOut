import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getCurrentSessionBootstrap,
  getCurrentSessionProfile,
  getCurrentTermsStatus,
  acceptCurrentSessionDpdpNotice,
  updateCurrentSessionProfile,
} from "../controllers/profile-controller.js";
import { getMySpendingAnalytics } from "../controllers/marketing-controller.js";
import { deleteMySession, getMySessions } from "../controllers/session-controller.js";
import { updateProfileSchema } from "../validators/profile.js";

const router = Router();

router.get("/me", asyncHandler(getCurrentSessionProfile));
router.get("/bootstrap", asyncHandler(getCurrentSessionBootstrap));
router.get("/terms-status", asyncHandler(getCurrentTermsStatus));
router.get("/spending-analytics", asyncHandler(getMySpendingAnalytics));
router.get("/sessions", asyncHandler(getMySessions));
router.delete("/sessions/:sessionId", asyncHandler(deleteMySession));
router.post("/dpdp-notice", asyncHandler(acceptCurrentSessionDpdpNotice));
router.patch(
  "/me",
  validate({ body: updateProfileSchema }),
  asyncHandler(updateCurrentSessionProfile)
);

// Role assignment after signup (used by AuthCallback)
router.post("/role", asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!role) return res.status(400).json({ success: false, error: "role required" });
  const currentRole = req.auth.profile.default_role;
  if (role !== currentRole) {
    return res.status(403).json({ success: false, error: "Account roles cannot be changed through this endpoint." });
  }
  res.json({ success: true, data: { role: currentRole } });
}));

export default router;
