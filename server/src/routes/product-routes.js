import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  boostProduct,
  bulkUploadStoreProducts,
  createStoreProduct,
  deleteStoreProduct,
  getStoreProducts,
  getPublicProducts,
  getProductReservations,
  reserveProduct,
  settleProductListingFee,
  updateStoreProduct,
  uploadProductImage,
} from "../controllers/product-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { productImageUpload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import {
  createProductSchema,
  productReservationSchema,
  updateProductSchema,
} from "../validators/product.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/public", asyncHandler(getPublicProducts));
router.get(
  "/reservations",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(getProductReservations)
);
router.get(
  "/",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(getStoreProducts)
);
router.post(
  "/",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: createProductSchema }),
  asyncHandler(createStoreProduct)
);
router.post(
  "/bulk-upload",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(bulkUploadStoreProducts)
);
router.post(
  "/:productId/image",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  productImageUpload.single("image"),
  asyncHandler(uploadProductImage)
);
router.post(
  "/:productId/listing-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(settleProductListingFee)
);
router.post(
  "/:productId/reservations",
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  validate({ body: productReservationSchema }),
  asyncHandler(reserveProduct)
);
router.post(
  "/:productId/boost",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(boostProduct)
);
router.patch(
  "/:productId",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: updateProductSchema }),
  asyncHandler(updateStoreProduct)
);
router.delete(
  "/:productId",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(deleteStoreProduct)
);

export default router;
