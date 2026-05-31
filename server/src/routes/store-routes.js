import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getMyStores,
  getPublicStores,
  getStoreMenuQr,
  getStorePayout,
  payStoreVisibility,
  registerStore,
  updateStorePayout,
  updateMyStore,
  uploadStoreBanner,
  uploadStoreLogo,
} from "../controllers/store-controller.js";
import { getMyStoreAnalytics } from "../controllers/marketing-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { storeAssetUpload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { createStoreSchema, payoutSetupSchema, updateStoreSchema } from "../validators/store.js";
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
  "/:storeId/logo",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  storeAssetUpload.single("image"),
  asyncHandler(uploadStoreLogo)
);
router.post(
  "/:storeId/banner",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  storeAssetUpload.single("image"),
  asyncHandler(uploadStoreBanner)
);
router.get(
  "/:storeId/menu-qr",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getStoreMenuQr)
);
router.get(
  "/:storeId/analytics",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getMyStoreAnalytics)
);
router.post(
  "/:storeId/visibility-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(payStoreVisibility)
);
router.get(
  "/:storeId/payout-setup",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getStorePayout)
);
router.patch(
  "/:storeId/payout-setup",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: payoutSetupSchema }),
  asyncHandler(updateStorePayout)
);
router.patch(
  "/:storeId",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: updateStoreSchema }),
  asyncHandler(updateMyStore)
);

export default router;
