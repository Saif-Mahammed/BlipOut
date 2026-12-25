import { z } from "zod";

export const placeOrderSchema = z.object({
  storeId: z.string().uuid(),
  addressId: z.string().uuid().optional(),
  deliveryAddress: z.object({
    label: z.string().max(500).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    locality: z.string().max(120).optional(),
    city: z.string().max(120).optional(),
    state: z.string().max(120).optional(),
    pincode: z.string().max(16).optional(),
  }).optional(),
  paymentMethod: z.enum(["wallet", "gateway"]),
  walletAmount: z.number().nonnegative().optional(),
  discountTotal: z.number().nonnegative().optional(),
  couponId: z.string().uuid().optional(),
  tipAmountPaise: z.number().int().nonnegative().max(50000).optional(),
  fulfillmentType: z.enum(["delivery", "store_delivery", "pickup"]).optional(),
  scheduledFor: z.string().datetime().optional(),
  distanceKm: z.number().nonnegative().optional(),
  distanceMeters: z.number().nonnegative().optional(),
  gatewayOrderId: z.string().min(3).optional(),
  gatewayPaymentId: z.string().min(3).optional(),
  gatewaySignature: z.string().min(16).optional(),
  gatewayPaymentLinkId: z.string().min(3).optional(),
  gatewayTransferId: z.string().min(3).nullable().optional(),
  gatewayTransferStatus: z.string().max(64).nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "pending",
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "store_handoff",
    "out_for_delivery",
    "cancelled",
    "disputed",
    "returned",
  ]),
  note: z.string().max(500).optional(),
});

export const deliveryOtpSchema = z.object({
  otp: z.string().regex(/^\d{4}$/),
});

export const addOrderCommentSchema = z.object({
  message: z.string().min(1).max(1000),
});

export const addOrderProofSchema = z.object({
  proofType: z.enum(["pickup_photo", "package_photo", "handover_photo"]),
  note: z.string().max(500).optional(),
});
