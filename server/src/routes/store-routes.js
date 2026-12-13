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
  submitStoreKyc,
  uploadStoreBanner,
  uploadStoreLogo,
  postStoreInquiry,
  getMyStoreInquiries,
  getStoreInquiries,
  postStoreInquiryReply,
  postStoreSubscription,
} from "../controllers/store-controller.js";
import { getMyStoreAnalytics } from "../controllers/marketing-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { storeAssetUpload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { createStoreSchema, payoutSetupSchema, sellerKycSchema, updateStoreSchema } from "../validators/store.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/public", asyncHandler(getPublicStores));
router.post("/:storeId/inquiries", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(postStoreInquiry));
router.get("/:storeId/my-inquiries", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(getMyStoreInquiries));
router.get("/:storeId/inquiries", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getStoreInquiries));
router.post("/:storeId/inquiries/:inquiryId/reply", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(postStoreInquiryReply));
router.post("/:storeId/subscription", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(postStoreSubscription));
router.get("/mine", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getMyStores));
router.post(
  "/:storeId/kyc",
  requireRole(ROLES.STORE_OWNER),
  validate({ body: sellerKycSchema }),
  asyncHandler(submitStoreKyc),
);
router.post(
  "/",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: createStoreSchema }),
  asyncHandler(async (req, res) => {
    if (req.auth.profile.default_role === ROLES.THELA_VENDOR) {
      return res.status(201).json({
        success: true,
        data: {
          id: req.auth.profile.id,
          owner_user_id: req.auth.profile.id,
          business_name: req.body.businessName || req.auth.profile.full_name || "Street Cart",
          vendor_type: "THELA",
          onboarding_status: "approved",
        },
      });
    }
    return registerStore(req, res);
  })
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
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: updateStoreSchema }),
  asyncHandler(updateMyStore)
);

export default router;
