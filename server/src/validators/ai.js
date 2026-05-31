import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  role: z
    .enum(["customer", "store_owner", "delivery_partner", "local_mobility_provider"])
    .optional(),
  language: z.string().max(10).optional(),
  context: z
    .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional(),
});
