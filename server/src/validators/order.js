import { z } from "zod";

export const placeOrderSchema = z.object({
  storeId: z.string().uuid(),
  addressId: z.string().uuid(),
  paymentMethod: z.enum(["wallet", "gateway"]),
  walletAmount: z.number().nonnegative().optional(),
  discountTotal: z.number().nonnegative().optional(),
  couponId: z.string().uuid().optional(),
  tipAmountPaise: z.number().int().nonnegative().max(50000).optional(),
  fulfillmentType: z.enum(["delivery", "pickup"]).optional(),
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
    "assigned_to_partner",
    "picked_up",
    "out_for_delivery",
    "in_transit",
    "delivered",
    "failed",
    "delivery_failed",
    "cancelled",
    "disputed",
    "returned",
  ]),
  note: z.string().max(500).optional(),
});

export const addOrderCommentSchema = z.object({
  message: z.string().min(1).max(1000),
});

export const addOrderProofSchema = z.object({
  proofType: z.enum(["pickup_photo", "package_photo", "handover_photo"]),
  note: z.string().max(500).optional(),
});
