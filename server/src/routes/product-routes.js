import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  boostProduct,
  createStoreProduct,
  getPublicProducts,
  settleProductListingFee,
} from "../controllers/product-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { validate } from "../middleware/validate.js";
import { createProductSchema } from "../validators/product.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/public", asyncHandler(getPublicProducts));
router.post(
  "/",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: createProductSchema }),
  asyncHandler(createStoreProduct)
);
router.post(
  "/:productId/listing-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(settleProductListingFee)
);
router.post(
  "/:productId/boost",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(boostProduct)
);

export default router;
