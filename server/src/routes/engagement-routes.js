import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  createFavorite,
  createNewReview,
  deleteFavorite,
  getFavorites,
  getReviews,
} from "../controllers/engagement-controller.js";
import { validate } from "../middleware/validate.js";
import { reviewPhotoUpload } from "../middleware/upload.js";
import { favoriteSchema, reviewSchema } from "../validators/engagement.js";

const router = Router();

router.get("/favorites", asyncHandler(getFavorites));
router.post("/favorites", validate({ body: favoriteSchema }), asyncHandler(createFavorite));
router.delete("/favorites/:favoriteId", asyncHandler(deleteFavorite));
router.get("/reviews", asyncHandler(getReviews));
router.post(
  "/reviews",
  reviewPhotoUpload.single("photo"),
  validate({ body: reviewSchema }),
  asyncHandler(createNewReview),
);

export default router;
