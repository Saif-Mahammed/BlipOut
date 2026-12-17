import { z } from "zod";

const savedLocationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().min(3).max(240),
  coords: z
    .object({
      lat: z.number().finite().optional(),
      lng: z.number().finite().optional(),
    })
    .partial()
    .optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: z
    .string()
    .trim()
    .min(8)
    .max(32)
    .regex(/^[+0-9\s-]+$/, "Phone number contains invalid characters.")
    .optional(),
  address: z.string().trim().min(3).max(240).optional(),
  preferredPayment: z.string().trim().min(2).max(80).optional(),
  preferredLanguage: z.enum(["en", "hi", "ta", "te", "mr", "bn", "gu", "kn", "ml", "pa"]).optional(),
  whatsappNotificationsEnabled: z.boolean().optional(),
  lastLatitude: z.number().finite().optional(),
  lastLongitude: z.number().finite().optional(),
  savedLocations: z.array(savedLocationSchema).max(10).optional(),
});
