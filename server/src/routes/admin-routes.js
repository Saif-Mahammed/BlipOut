import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import {
  createLocality,
  getBusinessConfiguration,
  getStats,
  getSummary,
  listLocalities,
  listPendingStores,
  listUsers,
  patchAppSettings,
  patchFeatureFlags,
  patchFeeConfigurations,
  patchTaxConfigurations,
  setStoreVisibility,
  updateStoreOnboarding,
} from "../controllers/admin-controller.js";
import {
  createLocalitySchema,
  updateAppSettingsSchema,
  updateFeatureFlagsSchema,
  updateFeeConfigurationsSchema,
  updateStoreVisibilitySchema,
  updateTaxConfigurationsSchema,
} from "../validators/admin.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.use(requireRole(ROLES.ADMIN));

router.get("/config", asyncHandler(getBusinessConfiguration));
router.get("/stats", asyncHandler(getStats));
router.get("/users", asyncHandler(listUsers));
router.get("/stores/pending", asyncHandler(listPendingStores));
router.patch("/stores/:storeId/onboarding", asyncHandler(updateStoreOnboarding));
router.patch(
  "/feature-flags",
  validate({ body: updateFeatureFlagsSchema }),
  asyncHandler(patchFeatureFlags)
);
router.patch(
  "/settings",
  validate({ body: updateAppSettingsSchema }),
  asyncHandler(patchAppSettings)
);
router.patch(
  "/fees",
  validate({ body: updateFeeConfigurationsSchema }),
  asyncHandler(patchFeeConfigurations)
);
router.patch(
  "/taxes",
  validate({ body: updateTaxConfigurationsSchema }),
  asyncHandler(patchTaxConfigurations)
);
router.get("/reports/summary", asyncHandler(getSummary));
router.get("/localities", asyncHandler(listLocalities));
router.post(
  "/localities",
  validate({ body: createLocalitySchema }),
  asyncHandler(createLocality)
);
router.patch(
  "/stores/:storeId/visibility",
  validate({ body: updateStoreVisibilitySchema }),
  asyncHandler(setStoreVisibility)
);

export default router;
