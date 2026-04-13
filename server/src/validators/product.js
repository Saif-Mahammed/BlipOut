import { z } from "zod";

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
  imageUrl: z.string().url().optional(),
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
  imageUrl: z.string().url().optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  gstRate: z.number().min(0).max(100).optional(),
  gstMode: z.enum(["no_gst", "gst_included", "gst_extra"]).optional(),
});
