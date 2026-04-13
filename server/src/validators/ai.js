import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  role: z.enum(["customer", "store_owner"]).optional(),
  context: z
    .object({
      storeName: z.string().nullable().optional(),
      productName: z.string().nullable().optional(),
      activeTab: z.string().nullable().optional(),
    })
    .optional(),
});
