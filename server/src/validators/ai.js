import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  role: z.enum(["customer", "store_owner"]).optional(),
  context: z
    .object({
      storeName: z.string().optional(),
      productName: z.string().optional(),
      activeTab: z.string().optional(),
    })
    .optional(),
});
