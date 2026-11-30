import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAdmin } from "../middleware/require-admin.js";
import { resolveAdminOrderTicket } from "../controllers/order-ticket-controller.js";
import { validate } from "../middleware/validate.js";
import { auditLog } from "../middleware/audit-log.js";
import {
  createLocality,
  getBusinessConfiguration,
  getAdminOverview,
  getStats,
  getSummary,
  getStoreProducts,
  listAllStores,
  listLocalities,
  listPendingStores,
  listUsers,
  patchAppSettings,
  patchFeatureFlags,
  patchFeeConfigurations,
  patchTaxConfigurations,
  setStoreVisibility,
  updateStoreOnboarding,
  updateStoreKycVerification,
  getStoreKycDetails,
  listAdminOrderTickets,
} from "../controllers/admin-controller.js";
import { createAdminCoupon, listAdminCoupons } from "../controllers/marketing-controller.js";
import {
  createLocalitySchema,
  updateAppSettingsSchema,
  updateFeatureFlagsSchema,
  updateFeeConfigurationsSchema,
  updateStoreVisibilitySchema,
  updateTaxConfigurationsSchema,
} from "../validators/admin.js";
const router = Router();

router.use(requireAdmin);

router.get("/config", asyncHandler(getBusinessConfiguration));
router.get("/overview", asyncHandler(getAdminOverview));
router.get("/tickets", asyncHandler(listAdminOrderTickets));
router.post("/tickets/:ticketId/resolve", asyncHandler(resolveAdminOrderTicket));
router.get("/stats", asyncHandler(getStats));
router.get("/users", asyncHandler(listUsers));
router.get("/stores/pending", asyncHandler(listPendingStores));
router.get("/stores", asyncHandler(listAllStores));
router.get("/stores/:storeId/kyc", auditLog("view_store_kyc"), asyncHandler(getStoreKycDetails));
router.get("/stores/:storeId/products", asyncHandler(getStoreProducts));
router.patch("/stores/:storeId/onboarding", auditLog("update_store_onboarding"), asyncHandler(updateStoreOnboarding));
router.patch("/stores/:storeId/kyc", auditLog("update_store_kyc"), asyncHandler(updateStoreKycVerification));
router.patch(
  "/feature-flags",
  validate({ body: updateFeatureFlagsSchema }),
  auditLog("update_feature_flags"),
  asyncHandler(patchFeatureFlags)
);
router.patch(
  "/settings",
  validate({ body: updateAppSettingsSchema }),
  auditLog("update_app_settings"),
  asyncHandler(patchAppSettings)
);
router.patch(
  "/fees",
  validate({ body: updateFeeConfigurationsSchema }),
  auditLog("update_fee_configurations"),
  asyncHandler(patchFeeConfigurations)
);
router.patch(
  "/taxes",
  validate({ body: updateTaxConfigurationsSchema }),
  auditLog("update_tax_configurations"),
  asyncHandler(patchTaxConfigurations)
);
router.get("/reports/summary", asyncHandler(getSummary));
router.get("/coupons", asyncHandler(listAdminCoupons));
router.post("/coupons", auditLog("create_coupon"), asyncHandler(createAdminCoupon));
router.get("/localities", asyncHandler(listLocalities));
router.post(
  "/localities",
  validate({ body: createLocalitySchema }),
  auditLog("create_locality"),
  asyncHandler(createLocality)
);
router.patch(
  "/stores/:storeId/visibility",
  validate({ body: updateStoreVisibilitySchema }),
  auditLog("set_store_visibility"),
  asyncHandler(setStoreVisibility)
);

export default router;
