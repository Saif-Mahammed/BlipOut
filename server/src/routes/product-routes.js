import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  boostProduct,
  createStoreProduct,
  deleteStoreProduct,
  getStoreProducts,
  getPublicProducts,
  settleProductListingFee,
  updateStoreProduct,
} from "../controllers/product-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import { createProductSchema, updateProductSchema } from "../validators/product.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/public", asyncHandler(getPublicProducts));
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
  "/:productId/listing-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  asyncHandler(settleProductListingFee)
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
