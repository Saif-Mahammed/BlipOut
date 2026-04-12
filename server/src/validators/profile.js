import { z } from "zod";

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: z
    .string()
    .trim()
    .min(8)
    .max(32)
    .regex(/^[+0-9\s-]+$/, "Phone number contains invalid characters.")
    .optional(),
});
