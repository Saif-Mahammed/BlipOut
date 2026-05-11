import { Router } from "express";
import { ROLES } from "../config/constants.js";
import { requireRole } from "../middleware/require-role.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  addWishlistProduct,
  deleteWishlistProduct,
  getWishlist,
} from "../controllers/wishlist-controller.js";

const router = Router();

router.use(requireRole(ROLES.CUSTOMER, ROLES.ADMIN));
router.get("/", asyncHandler(getWishlist));
router.post("/:productId", asyncHandler(addWishlistProduct));
router.delete("/:productId", asyncHandler(deleteWishlistProduct));

export default router;
