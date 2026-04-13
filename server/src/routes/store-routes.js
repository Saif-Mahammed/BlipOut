import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getMyStores,
  getPublicStores,
  payStoreVisibility,
  registerStore,
  updateMyStore,
} from "../controllers/store-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import { createStoreSchema, updateStoreSchema } from "../validators/store.js";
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
router.patch(
  "/:storeId",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: updateStoreSchema }),
  asyncHandler(updateMyStore)
);

export default router;
