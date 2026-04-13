import { z } from "zod";

export const createStoreSchema = z.object({
  businessName: z.string().min(2),
  legalName: z.string().min(2),
  description: z.string().max(500).optional(),
  phone: z.string().min(8),
  email: z.string().email(),
  localityId: z.string().uuid().optional(),
  addressLine1: z.string().min(4),
  addressLine2: z.string().optional(),
  locality: z.string().min(2),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  gstRegistered: z.boolean().default(false),
  gstin: z.string().optional(),
  billingAddress: z.string().min(4),
});

export const updateStoreSchema = z.object({
  businessName: z.string().min(2).optional(),
  phone: z.string().min(8).optional(),
  email: z.string().email().optional(),
  addressLine1: z.string().min(4).optional(),
  description: z.string().max(500).optional(),
});
