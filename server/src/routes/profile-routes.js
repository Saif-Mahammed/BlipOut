import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getCurrentSessionBootstrap,
  getCurrentSessionProfile,
  updateCurrentSessionProfile,
} from "../controllers/profile-controller.js";
import { updateProfileSchema } from "../validators/profile.js";

const router = Router();

router.get("/me", asyncHandler(getCurrentSessionProfile));
router.get("/bootstrap", asyncHandler(getCurrentSessionBootstrap));
router.patch(
  "/me",
  validate({ body: updateProfileSchema }),
  asyncHandler(updateCurrentSessionProfile)
);

// Role assignment after signup (used by AuthCallback)
router.post("/role", asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!role) return res.status(400).json({ success: false, error: "role required" });
  // Role is already set via localStorage on the frontend; this endpoint is a no-op
  // for the dev bypass flow but exists so AuthCallback doesn't get a 404.
  res.json({ success: true, data: { role } });
}));

export default router;
