import { z } from "zod";

const imageUrlSchema = z
  .string()
  .refine(
    (value) =>
      /^https?:\/\//i.test(value) || /^data:image\/[a-zA-Z+.-]+(?:;[^,]+)?,/i.test(value),
    "Expected a valid image URL or data image."
  );

export const createProductSchema = z.object({
  storeId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  name: z.string().min(2),
  description: z.string().max(1000).optional(),
  sku: z.string().optional(),
  barcode: z.string().max(80).optional(),
  price: z.number().nonnegative(),
  comparePrice: z.number().nonnegative().optional(),
  flashPricePaise: z.number().int().nonnegative().optional(),
  flashEndsAt: z.string().datetime().optional(),
  stockQty: z.number().int().nonnegative().optional(),
  stock_qty: z.number().int().nonnegative().optional(),
  unit: z.string().min(1).default("unit"),
  imageUrl: imageUrlSchema.optional(),
  isActive: z.boolean().default(true),
  ageRestricted: z.boolean().default(false),
  gstRate: z.number().min(0).max(100).default(0),
  gstMode: z.enum(["no_gst", "gst_included", "gst_extra"]).default("no_gst"),
}).transform((value) => ({
  ...value,
  stockQty: value.stockQty ?? value.stock_qty ?? 0,
}));

export const updateProductSchema = z.object({
  categoryId: z.string().uuid().optional(),
  name: z.string().min(2).optional(),
  description: z.string().max(1000).optional(),
  sku: z.string().optional(),
  barcode: z.string().max(80).optional(),
  price: z.number().nonnegative().optional(),
  comparePrice: z.number().nonnegative().optional(),
  flashPricePaise: z.number().int().nonnegative().optional(),
  flashEndsAt: z.string().datetime().optional(),
  stockQty: z.number().int().nonnegative().optional(),
  stock_qty: z.number().int().nonnegative().optional(),
  unit: z.string().min(1).optional(),
  imageUrl: imageUrlSchema.optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  ageRestricted: z.boolean().optional(),
  gstRate: z.number().min(0).max(100).optional(),
  gstMode: z.enum(["no_gst", "gst_included", "gst_extra"]).optional(),
}).transform((value) => ({
  ...value,
  stockQty: value.stockQty ?? value.stock_qty,
}));

export const productReservationSchema = z.object({
  quantity: z.number().int().positive().max(10).default(1),
  note: z.string().max(300).optional(),
});
