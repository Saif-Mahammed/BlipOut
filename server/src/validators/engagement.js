import { z } from "zod";

export const favoriteSchema = z
  .object({
    storeId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
  })
  .refine((value) => value.storeId || value.productId, {
    message: "Either storeId or productId is required.",
  });

export const reviewSchema = z.object({
  orderId: z.string().uuid().optional(),
  storeId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  deliveryPartnerId: z.string().uuid().optional(),
  vendorUserId: z.string().uuid().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(250).optional(),
});

export const deliveryPartnerReviewSchema = z.object({
  orderId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(250).optional(),
});
