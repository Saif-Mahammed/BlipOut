import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  session_id: z.string().max(100).optional(),
  role: z
    .enum(["customer", "store_owner", "thela_vendor", "local_mobility_provider", "admin"])
    .optional(),
  language: z.string().max(10).optional(),
  context: z
    .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional(),
});

export const assistantCancelOrderSchema = z.object({
  confirm: z.literal(true),
});
