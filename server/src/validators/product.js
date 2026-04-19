import { z } from "zod";

const imageUrlSchema = z
  .string()
  .refine(
    (value) =>
      /^https?:\/\//i.test(value) || /^data:image\/[a-zA-Z+.-]+(?:;[^,]+)?,/i.test(value),
    "Expected a valid image URL or data image."
  );

export const createProductSchema = z.object({
  storeId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
  name: z.string().min(2),
  description: z.string().max(1000).optional(),
  sku: z.string().optional(),
  price: z.number().nonnegative(),
  comparePrice: z.number().nonnegative().optional(),
  stockQty: z.number().int().nonnegative(),
  unit: z.string().min(1),
  imageUrl: imageUrlSchema.optional(),
  isActive: z.boolean().default(true),
  gstRate: z.number().min(0).max(100).default(0),
  gstMode: z.enum(["no_gst", "gst_included", "gst_extra"]).default("no_gst"),
});

export const updateProductSchema = z.object({
  categoryId: z.string().uuid().optional(),
  name: z.string().min(2).optional(),
  description: z.string().max(1000).optional(),
  sku: z.string().optional(),
  price: z.number().nonnegative().optional(),
  comparePrice: z.number().nonnegative().optional(),
  stockQty: z.number().int().nonnegative().optional(),
  unit: z.string().min(1).optional(),
  imageUrl: imageUrlSchema.optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  gstRate: z.number().min(0).max(100).optional(),
  gstMode: z.enum(["no_gst", "gst_included", "gst_extra"]).optional(),
});
