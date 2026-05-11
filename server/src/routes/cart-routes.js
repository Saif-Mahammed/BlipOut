import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { getCart, putCart } from "../controllers/cart-controller.js";

const router = Router();

router.get("/", asyncHandler(getCart));
router.put("/", asyncHandler(putCart));

export default router;
