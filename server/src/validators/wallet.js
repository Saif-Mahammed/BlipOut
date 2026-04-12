import { z } from "zod";

export const walletTopupSchema = z.object({
  amount: z.number().positive(),
  gatewayProvider: z.string().optional(),
  note: z.string().max(200).optional(),
});
