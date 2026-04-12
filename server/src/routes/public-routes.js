import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { getPublicProducts } from "../controllers/product-controller.js";
import { getPublicStores } from "../controllers/store-controller.js";
import { getReviews } from "../controllers/engagement-controller.js";

const router = Router();

router.get("/stores", asyncHandler(getPublicStores));
router.get("/products", asyncHandler(getPublicProducts));
router.get("/reviews", asyncHandler(getReviews));

export default router;
