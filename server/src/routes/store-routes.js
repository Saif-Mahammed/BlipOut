import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getMyStores,
  getPublicStores,
  payStoreVisibility,
  registerStore,
} from "../controllers/store-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import { createStoreSchema } from "../validators/store.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/public", asyncHandler(getPublicStores));
router.get("/mine", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getMyStores));
router.post(
  "/",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: createStoreSchema }),
  asyncHandler(registerStore)
);
router.post(
  "/:storeId/visibility-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(payStoreVisibility)
);

export default router;
