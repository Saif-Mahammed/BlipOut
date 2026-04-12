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

export default router;
