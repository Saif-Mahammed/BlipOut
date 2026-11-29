import { z } from "zod";

export const createStoreSchema = z.object({
  businessName: z.string().min(2),
  legalName: z.string().min(2),
  vendorType: z.enum(["KIRANA", "BIG_STORE"]).default("KIRANA"),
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
  visibilityActive: z.boolean().optional(),
  selfDeliveryEnabled: z.boolean().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  locationUpdatedAt: z.string().datetime().optional(),
  specials: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    price: z.number().nonnegative().nullable().optional(),
  })).max(30).optional(),
  specialsUpdatedAt: z.string().datetime().optional(),
  routePoint: z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    at: z.string().datetime().optional(),
  }).optional(),
  isOpen: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  pickupEnabled: z.boolean().optional(),
  gstRegistered: z.boolean().optional(),
  gstin: z.string().max(32).optional().nullable(),
  billingAddress: z.string().min(4).optional(),
});

export const payoutSetupSchema = z.object({
  razorpayRouteAccountId: z.string().trim().regex(/^acc_[A-Za-z0-9]+$/).optional().or(z.literal("")),
  payoutAccountName: z.string().trim().max(120).optional().or(z.literal("")),
  payoutUpiId: z.string().trim().max(120).optional().or(z.literal("")),
  bankAccountNumber: z.string().trim().max(32).optional().or(z.literal("")),
  ifsc: z.string().trim().max(16).optional().or(z.literal("")),
});
