import crypto from "crypto";

function addWorkingDays(date, days) {
  const result = new Date(date);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (result.getDay() !== 0) added++; // skip Sundays
  }
  return result;
}

const ESCROW_WORKING_DAYS = 7;
import {
  FEATURE_FLAGS,
  ORDER_STATUS,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  WALLET_TRANSACTION_TYPE,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import {
  calculateDeliveryPartnerPayout,
  canProductBePublic,
  canStoreBePublic,
} from "./fee-service.js";
import { createPaymentRecord } from "./payment-service.js";
import { validateDeliveryCompletion } from "./proof-service.js";
import { calculateProductTax, calculateServiceTax } from "./tax-service.js";
import { creditWallet, debitWallet, refundToWallet } from "./wallet-service.js";
import { recordCouponUse, validateCouponById } from "./coupon-service.js";
import {
  calculateConvenienceFee,
  calculateDeliveryFee,
} from "./pricing-service.js";
import { assertNotBlocklisted } from "./blocklist-service.js";
import {
  calculateVendorEarnings,
  getCommissionRateForVendor,
  normalizeVendorTypeForSnapshot,
} from "./vendor-service.js";
import { ROLES } from "../config/constants.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError, assertCondition } from "../utils/app-error.js";
import { paginationEnvelope, parsePagination } from "../utils/pagination.js";
import {
  notifyOrderPlaced,
  notifyOrderStatus,
  notifyRiderAvailable,
} from "./notification-service.js";
import {
  assertRazorpayOrderContext,
  createRazorpayRefund,
  fetchPaidRazorpayPaymentLink,
  fetchPaidRazorpayOrder,
  verifyRazorpaySignature,
} from "./razorpay-service.js";
import {
  sendOrderConfirmation,
  sendOrderStatusUpdate,
  notifyOrderConfirmed as notifyWhatsAppOrderConfirmed,
  notifyOutForDelivery as notifyWhatsAppOutForDelivery,
  notifyOrderDelivered as notifyWhatsAppOrderDelivered,
  notifyOrderCancelled as notifyWhatsAppOrderCancelled,
  sendReviewRequest,
} from "./whatsapp-service.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function calculateRefundableOrderAmount(order) {
  const grandTotal = Number(order.grand_total || 0);
  const nonRefundableFees = Number(order.convenience_fee || 0) + Number(order.platform_fee || 0);
  return roundMoney(Math.max(0, grandTotal - nonRefundableFees));
}

function wasStorePayoutCreditedToWallet(order) {
  if (Number(order.paid_via_wallet_amount || 0) > 0) return true;

  const metadata = order.gateway_metadata_json || {};
  return metadata.source === "razorpay_platform_hold";
}

export async function refundCustomerAndReversePayout(client, order, reason) {
  const refundableAmount = calculateRefundableOrderAmount(order);
  const gatewayPaidAmount = Number(order.paid_via_gateway_amount || 0);
  const gatewayRefundAmount = roundMoney(Math.min(refundableAmount, gatewayPaidAmount));
  let walletRefundAmount = roundMoney(refundableAmount - gatewayRefundAmount);

  if (gatewayRefundAmount > 0) {
    const gatewayPayment = await findRefundableRazorpayPayment(client, order.id);
    if (gatewayPayment?.gateway_txn_id?.startsWith("pay_")) {
      try {
        const refund = await createRazorpayRefund(gatewayPayment.gateway_txn_id, {
          amount: Math.round(gatewayRefundAmount * 100),
          notes: {
            order_id: order.id,
            order_number: order.order_number,
            reason,
            policy: "Refund excludes only platform convenience fee.",
          },
        });

        await createPaymentRecord(client, {
          orderId: order.id,
          userId: order.user_id,
          storeId: order.store_id,
          paymentPurpose: PAYMENT_PURPOSE.ORDER_REFUND,
          gatewayProvider: "razorpay",
          gatewayTxnId: refund.id,
          amount: gatewayRefundAmount,
          taxAmount: 0,
          totalAmount: gatewayRefundAmount,
          status: PAYMENT_STATUS.REFUNDED,
          paidAt: new Date(),
          referenceType: "order",
          referenceId: order.id,
          metadataJson: {
            source: "razorpay_refund",
            originalPaymentId: gatewayPayment.gateway_txn_id,
            refundId: refund.id,
            reason,
          },
        });
      } catch (error) {
        walletRefundAmount = roundMoney(walletRefundAmount + gatewayRefundAmount);
        console.warn("[orders] Razorpay refund failed; falling back to wallet refund", {
          orderId: order.id,
          paymentId: gatewayPayment.gateway_txn_id,
          message: error?.message,
        });
      }
    } else {
      walletRefundAmount = roundMoney(walletRefundAmount + gatewayRefundAmount);
    }
  }

  if (walletRefundAmount > 0) {
    await refundToWallet(client, {
      orderId: order.id,
      userId: order.user_id,
      storeId: order.store_id,
      amount: walletRefundAmount,
      referenceType: "order",
      referenceId: order.id,
      note: `${reason} — refundable amount excludes only the platform convenience fee for order ${order.order_number}`,
    });
  }

  const storePayout = Number(order.store_payout_amount || 0);
  if (storePayout > 0 && wasStorePayoutCreditedToWallet(order)) {
    const storeResult = await client.query(
      "select owner_user_id from stores where id = $1",
      [order.store_id],
    );
    if (storeResult.rows[0]?.owner_user_id) {
      await debitWallet(client, {
        userId: storeResult.rows[0].owner_user_id,
        amount: storePayout,
        transactionType: WALLET_TRANSACTION_TYPE.REFUND,
        referenceType: "order",
        referenceId: order.id,
        note: `Payout reversed — ${reason.toLowerCase()} on order ${order.order_number}`,
      });
    }
  }
}

async function findRefundableRazorpayPayment(client, orderId) {
  const result = await client.query(
    `
      select gateway_txn_id, metadata_json, total_amount, paid_at, created_at
      from payments
      where order_id = $1
        and payment_purpose = $2
        and gateway_provider = 'razorpay'
        and status = $3
      order by paid_at desc nulls last, created_at desc
      limit 1
    `,
    [orderId, PAYMENT_PURPOSE.ORDER_PAYMENT, PAYMENT_STATUS.PAID],
  );
  return result.rows[0] || null;
}

function buildOrderNumber() {
  return `BO-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function isInventoryEnforcementEnabled(businessConfig) {
  return Boolean(businessConfig.featureFlags[FEATURE_FLAGS.INVENTORY_ENFORCEMENT_ENABLED]);
}

function assertOptionalCheckoutFeatures({ businessConfig, input }) {
  if (Number(input.tipAmountPaise || 0) > 0) {
    assertCondition(
      businessConfig.featureFlags[FEATURE_FLAGS.DELIVERY_TIPS_ENABLED],
      "Delivery tips are not enabled yet.",
      404,
      "DELIVERY_TIPS_DISABLED",
    );
  }

  if (input.scheduledFor) {
    assertCondition(
      businessConfig.featureFlags[FEATURE_FLAGS.ORDER_SCHEDULING_ENABLED],
      "Order scheduling is not enabled yet.",
      404,
      "ORDER_SCHEDULING_DISABLED",
    );
  }

  if (input.fulfillmentType === "pickup") {
    assertCondition(
      businessConfig.featureFlags[FEATURE_FLAGS.STORE_PICKUP_ENABLED],
      "Store pickup is not enabled yet.",
      404,
      "STORE_PICKUP_DISABLED",
    );
  }
}

async function enqueueReviewRequest({ phone, customerName, orderId, orderNumber }) {
  if (!phone) return;
  const payload = {
    type: "review_request",
    phone,
    customerName: customerName || "there",
    orderId,
    orderNumber,
    deliveryDate: new Date().toLocaleDateString("en-IN"),
    runAt: Date.now() + 30 * 60 * 1000,
  };

  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    await redis.zadd("blipout:jobs:whatsapp_review_requests", payload.runAt, JSON.stringify(payload));
    return;
  }

  setTimeout(() => {
    void sendReviewRequest(payload).catch((error) => {
      console.warn("[whatsapp] delayed review request failed", error?.message || error);
    });
  }, 30 * 60 * 1000).unref?.();
}

function hashToUnit(value = "") {
  const hash = crypto.createHash("sha1").update(String(value)).digest("hex");
  return Number.parseInt(hash.slice(0, 8), 16) / 0xffffffff;
}

function buildPartnerCoordinates(partner, store) {
  if (
    Number.isFinite(Number(partner?.last_latitude)) &&
    Number.isFinite(Number(partner?.last_longitude))
  ) {
    return {
      latitude: Number(partner.last_latitude),
      longitude: Number(partner.last_longitude),
    };
  }

  const baseLat = Number(store?.latitude || 0);
  const baseLng = Number(store?.longitude || 0);
  const latJitter = (hashToUnit(`${partner.id}:lat`) - 0.5) * 0.04;
  const lngJitter = (hashToUnit(`${partner.id}:lng`) - 0.5) * 0.04;
  return {
    latitude: baseLat + latJitter,
    longitude: baseLng + lngJitter,
  };
}

function distanceKm(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const deltaLat = toRad(Number(b.latitude) - Number(a.latitude));
  const deltaLng = toRad(Number(b.longitude) - Number(a.longitude));
  const lat1 = toRad(Number(a.latitude));
  const lat2 = toRad(Number(b.latitude));

  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;

  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

async function assignNearestAvailablePartner(client, order) {
  const store = await loadStore(client, order.store_id);
  const availablePartnersResult = await client.query(
    `
      select
        dp.*,
        p.full_name,
        p.phone as profile_phone,
        p.auth_subject,
        case when p.auth_subject = 'local-delivery_partner' then true else false end as is_local_dev_partner
      from delivery_partners dp
      join profiles p on p.id = dp.user_id
      where dp.is_available = true
        and dp.status = 'approved'
        and coalesce(dp.is_blocklisted, false) = false
        and not exists (
          select 1
          from orders active_orders
          where active_orders.delivery_partner_id = dp.id
            and active_orders.deleted_at is null
            and active_orders.status in ('ready_for_pickup', 'out_for_delivery', 'picked_up', 'in_transit')
        )
      order by dp.rating_avg desc, dp.updated_at asc
      for update of dp skip locked
    `
  );

  if (!availablePartnersResult.rowCount) {
    return null;
  }

  const rankedPartner = availablePartnersResult.rows
    .map((partner) => {
      const coords = buildPartnerCoordinates(partner, store);
      return {
        ...partner,
        estimated_distance_km: distanceKm(
          {
            latitude: Number(store.latitude || 0),
            longitude: Number(store.longitude || 0),
          },
          coords
        ),
      };
    })
    .sort((left, right) => {
      if (process.env.ENABLE_DEV_AUTH_BYPASS === "true") {
        if (left.is_local_dev_partner && !right.is_local_dev_partner) {
          return -1;
        }

        if (!left.is_local_dev_partner && right.is_local_dev_partner) {
          return 1;
        }
      }

      if (left.estimated_distance_km !== right.estimated_distance_km) {
        return left.estimated_distance_km - right.estimated_distance_km;
      }

      return Number(right.rating_avg || 0) - Number(left.rating_avg || 0);
    })[0];

  return rankedPartner || null;
}

async function loadStore(client, storeId) {
  const result = await client.query(
    "select * from stores where id = $1 and deleted_at is null",
    [storeId],
  );

  if (!result.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  return result.rows[0];
}

async function loadProductsForCheckout(client, items) {
  const productIds = items.map((item) => item.productId);
  const result = await client.query(
    `
      select *
      from products
      where id = any($1::uuid[])
        and deleted_at is null
      for update
    `,
    [productIds],
  );

  return result.rows;
}

async function loadProductsForPreview(client, items) {
  const productIds = items.map((item) => item.productId);
  const result = await client.query(
    `
      select *
      from products
      where id = any($1::uuid[])
        and deleted_at is null
    `,
    [productIds],
  );

  return result.rows;
}

export async function previewOrder(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertOptionalCheckoutFeatures({ businessConfig, input });
  const store = await loadStore(client, input.storeId);
  await assertNotBlocklisted("USER", actor.profile.id);
  await assertNotBlocklisted("VENDOR", store.id);
  const mergedItems = Array.from(
    input.items
      .reduce((accumulator, item) => {
        const current = accumulator.get(item.productId) || {
          productId: item.productId,
          quantity: 0,
        };
        current.quantity += Number(item.quantity);
        accumulator.set(item.productId, current);
        return accumulator;
      }, new Map())
      .values(),
  );
  const products = await loadProductsForPreview(client, mergedItems);
  const storeVisible = canStoreBePublic({ businessConfig, store });

  assertCondition(
    storeVisible,
    "This store is not currently available for ordering.",
    409,
    "STORE_NOT_VISIBLE",
  );

  const productMap = new Map(products.map((product) => [product.id, product]));

  let subtotal = 0;
  let productTaxTotal = 0;

  for (const item of mergedItems) {
    const product = productMap.get(item.productId);

    if (!product) {
      throw new AppError(
        `Product ${item.productId} not found.`,
        404,
        "PRODUCT_NOT_FOUND",
      );
    }

    assertCondition(
      canProductBePublic({ businessConfig, storeVisible, product }),
      `${product.name} is not available for checkout.`,
      409,
      "PRODUCT_NOT_AVAILABLE",
    );

    if (isInventoryEnforcementEnabled(businessConfig)) {
      assertCondition(
        Number(product.stock_qty) >= Number(item.quantity),
        `Insufficient stock for ${product.name}.`,
        409,
        "OUT_OF_STOCK",
      );
    }

    const taxBreakdown = calculateProductTax({
      storeGstRegistered: store.gst_registered,
      unitPrice: product.price,
      quantity: item.quantity,
      gstRate: product.gst_rate,
      gstMode: product.gst_mode,
    });

    const lineSubtotal = roundMoney(
      Number(product.price) * Number(item.quantity),
    );
    subtotal = roundMoney(subtotal + lineSubtotal);
    productTaxTotal = roundMoney(productTaxTotal + taxBreakdown.taxAmount);
  }

  const effectiveDistanceMeters = Number(input.distanceMeters ?? Number(input.distanceKm ?? 0) * 1000);
  const deliveryQuote = await calculateDeliveryFee(effectiveDistanceMeters);
  const fulfillmentType = input.fulfillmentType || "delivery";
  const deliveryFee = fulfillmentType === "pickup" ? 0 : deliveryQuote.finalDeliveryFee;
  const tipAmount = roundMoney(Number(input.tipAmountPaise || 0) / 100);
  const convenienceFee = await calculateConvenienceFee();
  const deliveryPartnerPayout = calculateDeliveryPartnerPayout({
    businessConfig,
    deliveryFee,
  });
  const platformFee = 0;
  const platformFeeTax = calculateServiceTax({
    amount: platformFee,
    isEnabled: businessConfig.featureFlags[FEATURE_FLAGS.GST_ON_PLATFORM_FEES],
    rate: businessConfig.taxConfigurations.platform_fee_gst?.rate ?? 0,
  }).taxAmount;

  let discountTotal = 0;
  if (input.couponId) {
    const couponValidation = await validateCouponById(client, {
      couponId: input.couponId,
      cartTotal: subtotal,
      storeId: input.storeId,
      userId: actor.profile.id,
    });
    if (!couponValidation.valid) {
      throw new AppError(
        couponValidation.reason || "Coupon is no longer valid.",
        409,
        "COUPON_INVALID",
      );
    }
    discountTotal = roundMoney(couponValidation.discountAmount || 0);
  }
  const vendorTypeSnapshot = normalizeVendorTypeForSnapshot(store);
  const commissionRateSnapshot = await getCommissionRateForVendor(store);
  const vendorEarnings = calculateVendorEarnings({
    itemsTotal: subtotal,
    commissionRate: commissionRateSnapshot,
  });
  const grandTotal = roundMoney(
    subtotal +
      productTaxTotal +
      deliveryFee +
      convenienceFee +
      platformFee +
      platformFeeTax -
      discountTotal +
      tipAmount,
  );
  const walletAmount = roundMoney(
    Math.min(Number(input.walletAmount || 0), grandTotal),
  );
  const gatewayAmount = roundMoney(grandTotal - walletAmount);
  const platformRevenueAmount = roundMoney(convenienceFee + vendorEarnings.commission);
  const tcsGstConfig = businessConfig.taxConfigurations.tcs_gst;
  const tcsItConfig = businessConfig.taxConfigurations.tcs_it;
  const tcsGstAmount = calculateServiceTax({
    amount: subtotal,
    isEnabled: tcsGstConfig?.is_enabled ?? false,
    rate: tcsGstConfig?.rate ?? 0,
  }).taxAmount;
  const storePayoutBeforeTcsIt = roundMoney(vendorEarnings.vendorNet + productTaxTotal - tcsGstAmount);
  const tcsItAmount = calculateServiceTax({
    amount: storePayoutBeforeTcsIt,
    isEnabled: tcsItConfig?.is_enabled ?? false,
    rate: tcsItConfig?.rate ?? 0,
  }).taxAmount;
  const storePayoutAmount = roundMoney(storePayoutBeforeTcsIt - tcsItAmount);

  return {
    subtotal,
    productTaxTotal,
    deliveryFee,
    platformFee,
    platformFeeTax,
    discountTotal,
    tipAmountPaise: Number(input.tipAmountPaise || 0),
    fulfillmentType,
    scheduledFor: input.scheduledFor || null,
    grandTotal,
    walletAmount,
    gatewayAmount,
    storePayoutAmount,
    deliveryPartnerPayoutAmount: deliveryPartnerPayout,
    platformRevenueAmount,
    convenienceFee,
    itemsTotal: subtotal,
    deliveryQuote,
    commissionRateSnapshot,
    vendorCommission: vendorEarnings.commission,
    vendorNetEarning: vendorEarnings.vendorNet,
    vendorTypeSnapshot,
    tcsGstAmount,
    tcsItAmount,
  };
}

export async function placeOrder(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertOptionalCheckoutFeatures({ businessConfig, input });
  const store = await loadStore(client, input.storeId);
  await assertNotBlocklisted("USER", actor.profile.id);
  await assertNotBlocklisted("VENDOR", store.id);
  const mergedItems = Array.from(
    input.items
      .reduce((accumulator, item) => {
        const current = accumulator.get(item.productId) || {
          productId: item.productId,
          quantity: 0,
        };
        current.quantity += Number(item.quantity);
        accumulator.set(item.productId, current);
        return accumulator;
      }, new Map())
      .values(),
  );
  const products = await loadProductsForCheckout(client, mergedItems);
  const storeVisible = canStoreBePublic({ businessConfig, store });

  assertCondition(
    storeVisible,
    "This store is not currently available for ordering.",
    409,
    "STORE_NOT_VISIBLE",
  );

  const productMap = new Map(products.map((product) => [product.id, product]));
  const orderItems = [];

  let subtotal = 0;
  let productTaxTotal = 0;

  for (const item of mergedItems) {
    const product = productMap.get(item.productId);

    if (!product) {
      throw new AppError(
        `Product ${item.productId} not found.`,
        404,
        "PRODUCT_NOT_FOUND",
      );
    }

    assertCondition(
      canProductBePublic({ businessConfig, storeVisible, product }),
      `${product.name} is not available for checkout.`,
      409,
      "PRODUCT_NOT_AVAILABLE",
    );

    if (isInventoryEnforcementEnabled(businessConfig)) {
      assertCondition(
        Number(product.stock_qty) >= Number(item.quantity),
        `Insufficient stock for ${product.name}.`,
        409,
        "OUT_OF_STOCK",
      );
    }

    const taxBreakdown = calculateProductTax({
      storeGstRegistered: store.gst_registered,
      unitPrice: product.price,
      quantity: item.quantity,
      gstRate: product.gst_rate,
      gstMode: product.gst_mode,
    });

    const lineSubtotal = roundMoney(
      Number(product.price) * Number(item.quantity),
    );
    subtotal = roundMoney(subtotal + lineSubtotal);
    productTaxTotal = roundMoney(productTaxTotal + taxBreakdown.taxAmount);

    orderItems.push({
      product,
      quantity: Number(item.quantity),
      taxBreakdown,
      lineSubtotal,
    });
  }

  const effectiveDistanceMeters = Number(input.distanceMeters ?? Number(input.distanceKm ?? 0) * 1000);
  const deliveryQuote = await calculateDeliveryFee(effectiveDistanceMeters);
  const fulfillmentType = input.fulfillmentType || "delivery";
  const deliveryFee = fulfillmentType === "pickup" ? 0 : deliveryQuote.finalDeliveryFee;
  const tipAmountPaise = Number(input.tipAmountPaise || 0);
  const tipAmount = roundMoney(tipAmountPaise / 100);
  const convenienceFee = await calculateConvenienceFee();
  const deliveryPartnerPayout = calculateDeliveryPartnerPayout({
    businessConfig,
    deliveryFee,
  });
  const platformFee = 0;
  const platformFeeTax = calculateServiceTax({
    amount: platformFee,
    isEnabled: businessConfig.featureFlags[FEATURE_FLAGS.GST_ON_PLATFORM_FEES],
    rate: businessConfig.taxConfigurations.platform_fee_gst?.rate ?? 0,
  }).taxAmount;

  let discountTotal = 0;
  if (input.couponId) {
    const couponValidation = await validateCouponById(client, {
      couponId: input.couponId,
      cartTotal: subtotal,
      storeId: input.storeId,
      userId: actor.profile.id,
    });
    if (!couponValidation.valid) {
      throw new AppError(
        couponValidation.reason || "Coupon is no longer valid.",
        409,
        "COUPON_INVALID",
      );
    }
    discountTotal = roundMoney(couponValidation.discountAmount || 0);
  }
  const vendorTypeSnapshot = normalizeVendorTypeForSnapshot(store);
  const commissionRateSnapshot = await getCommissionRateForVendor(store);
  const vendorEarnings = calculateVendorEarnings({
    itemsTotal: subtotal,
    commissionRate: commissionRateSnapshot,
  });
  const grandTotal = roundMoney(
    subtotal +
      productTaxTotal +
      deliveryFee +
      convenienceFee +
      platformFee +
      platformFeeTax -
      discountTotal +
      tipAmount,
  );

  let walletAmount = roundMoney(
    Math.min(Number(input.walletAmount || 0), grandTotal),
  );
  if (!businessConfig.featureFlags[FEATURE_FLAGS.WALLET_ENABLED]) {
    walletAmount = 0;
  }

  const gatewayAmount = roundMoney(grandTotal - walletAmount);
  const hasVerifiedGatewayPayment = Boolean(
    input.gatewayOrderId && input.gatewayPaymentId && input.gatewaySignature,
  );
  const hasPaidGatewayPaymentLink = Boolean(input.gatewayPaymentLinkId);
  let verifiedGatewayTransfer = null;
  const platformRevenueAmount = roundMoney(convenienceFee + vendorEarnings.commission);
  const tcsGstConfig = businessConfig.taxConfigurations.tcs_gst;
  const tcsItConfig = businessConfig.taxConfigurations.tcs_it;
  const tcsGstAmount = calculateServiceTax({
    amount: subtotal,
    isEnabled: tcsGstConfig?.is_enabled ?? false,
    rate: tcsGstConfig?.rate ?? 0,
  }).taxAmount;
  const storePayoutBeforeTcsIt = roundMoney(vendorEarnings.vendorNet + productTaxTotal - tcsGstAmount);
  const tcsItAmount = calculateServiceTax({
    amount: storePayoutBeforeTcsIt,
    isEnabled: tcsItConfig?.is_enabled ?? false,
    rate: tcsItConfig?.rate ?? 0,
  }).taxAmount;
  const storePayoutAmount = roundMoney(storePayoutBeforeTcsIt - tcsItAmount);
  if (gatewayAmount > 0) {
    assertCondition(
      hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink,
      "A verified gateway payment is required before placing this order.",
      402,
      "GATEWAY_PAYMENT_REQUIRED",
    );

    let gatewayPaymentId = input.gatewayPaymentId;
    if (hasPaidGatewayPaymentLink) {
      const paymentLink = await fetchPaidRazorpayPaymentLink(input.gatewayPaymentLinkId);
      assertCondition(
        paymentLink.notes?.userId === actor.profile.id,
        "Payment account mismatch.",
        403,
        "PAYMENT_ACCOUNT_MISMATCH",
      );
      assertCondition(
        paymentLink.notes?.storeId === input.storeId,
        "Payment store mismatch.",
        400,
        "PAYMENT_STORE_MISMATCH",
      );
      assertCondition(
        Number(paymentLink.amount) >= Math.round(gatewayAmount * 100),
        "Payment amount is less than the order total.",
        400,
        "PAYMENT_AMOUNT_MISMATCH",
      );
      gatewayPaymentId = paymentLink.payments?.[0]?.payment_id || input.gatewayPaymentId || paymentLink.id;
    } else {
      verifyRazorpaySignature({
        razorpayOrderId: input.gatewayOrderId,
        razorpayPaymentId: input.gatewayPaymentId,
        razorpaySignature: input.gatewaySignature,
      });
      const razorpayOrder = await fetchPaidRazorpayOrder(input.gatewayOrderId);
      assertRazorpayOrderContext(razorpayOrder, {
        userId: actor.profile.id,
        purpose: "store_order",
      });
      assertCondition(
        razorpayOrder.notes?.storeId === input.storeId,
        "Payment store mismatch.",
        400,
        "PAYMENT_STORE_MISMATCH",
      );
      assertCondition(
        Number(razorpayOrder.amount) >= Math.round(gatewayAmount * 100),
        "Payment amount is less than the order total.",
        400,
        "PAYMENT_AMOUNT_MISMATCH",
      );
      verifiedGatewayTransfer = razorpayOrder.transfers?.[0] || null;
      const transferAmountPaise = Number(verifiedGatewayTransfer?.amount || 0);
      if (verifiedGatewayTransfer) {
        assertCondition(
          transferAmountPaise === Math.round(storePayoutAmount * 100),
          "Seller transfer amount does not match the order payout.",
          400,
          "PAYMENT_TRANSFER_AMOUNT_MISMATCH",
        );
      }
    }
    input.gatewayPaymentId = gatewayPaymentId;

    const duplicateGatewayPayment = await client.query(
      `
        select
          p.id,
          o.*
        from payments p
        join orders o on o.id = p.order_id
        where p.gateway_provider = 'razorpay'
          and (
            p.gateway_txn_id = $1
            or p.metadata_json->>'gatewayPaymentLinkId' = $2
          )
          and o.deleted_at is null
        limit 1
      `,
      [input.gatewayPaymentId, input.gatewayPaymentLinkId ?? null],
    );
    if (duplicateGatewayPayment.rowCount) {
      const existingOrder = duplicateGatewayPayment.rows[0];
      assertCondition(
        existingOrder.user_id === actor.profile.id && existingOrder.store_id === input.storeId,
        "This gateway payment has already been used.",
        409,
        "GATEWAY_PAYMENT_ALREADY_USED",
      );
      return existingOrder;
    }
  }
  const orderResult = await client.query(
    `
      insert into orders (
        order_number,
        user_id,
        store_id,
        address_id,
        status,
        subtotal,
        product_tax_total,
        delivery_fee,
        platform_fee,
        platform_fee_tax,
        discount_total,
        grand_total,
        payment_status,
        payment_method,
        paid_via_wallet_amount,
        paid_via_gateway_amount,
        store_payout_amount,
        delivery_partner_payout_amount,
        platform_revenue_amount,
        convenience_fee,
        items_total,
        delivery_distance_meters,
        delivery_unit_meters_snapshot,
        delivery_unit_price_snapshot,
        delivery_fee_raw,
        delivery_fee_final,
        delivery_fee_cap_snapshot,
        commission_rate_snapshot,
        vendor_commission,
        vendor_net_earning,
        platform_earning,
        vendor_type_snapshot,
        payment_flow,
        gateway_order_id,
        gateway_payment_id,
        gateway_transfer_id,
        gateway_transfer_status,
        gateway_verified_at,
        gateway_metadata_json,
        tip_amount_paise,
        fulfillment_type,
        scheduled_for,
        tcs_gst_amount,
        tcs_it_amount,
        placed_at
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44, now()
      )
      returning *
    `,
    [
      buildOrderNumber(),
      actor.profile.id,
      input.storeId,
      input.addressId,
      ORDER_STATUS.PENDING,
      subtotal,
      productTaxTotal,
      deliveryFee,
      platformFee,
      platformFeeTax,
      discountTotal,
      grandTotal,
      gatewayAmount > 0 && !(hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink)
        ? PAYMENT_STATUS.PENDING
        : PAYMENT_STATUS.PAID,
      input.paymentMethod,
      walletAmount,
      gatewayAmount,
      storePayoutAmount,
      deliveryPartnerPayout,
      platformRevenueAmount,
      convenienceFee,
      subtotal,
      deliveryQuote.distanceMeters,
      deliveryQuote.deliveryUnitMeters,
      deliveryQuote.deliveryUnitPrice,
      deliveryQuote.rawDeliveryFee,
      deliveryQuote.finalDeliveryFee,
      deliveryQuote.deliveryFeeCapAmount,
      commissionRateSnapshot,
      vendorEarnings.commission,
      vendorEarnings.vendorNet,
      platformRevenueAmount,
      vendorTypeSnapshot,
      hasVerifiedGatewayPayment
        ? (verifiedGatewayTransfer ? "razorpay_route" : "razorpay_platform_hold")
        : hasPaidGatewayPaymentLink
          ? "razorpay_payment_link"
          : "wallet_ledger",
      input.gatewayOrderId ?? null,
      input.gatewayPaymentId ?? null,
      verifiedGatewayTransfer?.id ?? input.gatewayTransferId ?? null,
      verifiedGatewayTransfer?.status ?? input.gatewayTransferStatus ?? null,
      hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink ? new Date() : null,
      hasVerifiedGatewayPayment
        ? {
            source: verifiedGatewayTransfer ? "razorpay_route" : "razorpay_platform_hold",
            transferId: verifiedGatewayTransfer?.id ?? input.gatewayTransferId ?? null,
            transferStatus: verifiedGatewayTransfer?.status ?? input.gatewayTransferStatus ?? null,
            transferAmount: verifiedGatewayTransfer?.amount ?? null,
          }
        : hasPaidGatewayPaymentLink
          ? {
              source: "razorpay_payment_link",
              paymentLinkId: input.gatewayPaymentLinkId ?? null,
            }
        : {},
      tipAmountPaise,
      fulfillmentType,
      input.scheduledFor || null,
      tcsGstAmount,
      tcsItAmount,
    ],
  );

  const order = orderResult.rows[0];
  await recordCouponUse(client, input.couponId);

  for (const item of orderItems) {
    await client.query(
      `
        insert into order_items (
          order_id,
          product_id,
          product_name_snapshot,
          unit_price,
          quantity,
          gst_rate_snapshot,
          gst_mode_snapshot,
          tax_amount,
          total_amount
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        order.id,
        item.product.id,
        item.product.name,
        item.product.price,
        item.quantity,
        item.product.gst_rate,
        item.product.gst_mode,
        item.taxBreakdown.taxAmount,
        item.taxBreakdown.lineTotal,
      ],
    );

    if (isInventoryEnforcementEnabled(businessConfig)) {
      const stockUpdate = await client.query(
        `
          update products
          set stock_qty = stock_qty - $2,
              updated_at = now()
          where id = $1
            and stock_qty >= $2
        `,
        [item.product.id, item.quantity],
      );

      assertCondition(
        stockUpdate.rowCount === 1,
        `Insufficient stock for ${item.product.name}.`,
        422,
        "OUT_OF_STOCK",
      );
    }
  }

  await client.query(
    `
      insert into order_status_history (order_id, status, note, changed_by)
      values ($1, $2, $3, $4)
    `,
    [
      order.id,
      ORDER_STATUS.PENDING,
      "Order placed by customer.",
      actor.profile.id,
    ],
  );

  if (walletAmount > 0) {
    await debitWallet(client, {
      userId: actor.profile.id,
      amount: walletAmount,
      transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
      referenceType: "order",
      referenceId: order.id,
      note: `Wallet payment for order ${order.order_number}`,
    });

    await createPaymentRecord(client, {
      orderId: order.id,
      userId: actor.profile.id,
      storeId: input.storeId,
      paymentPurpose: PAYMENT_PURPOSE.ORDER_PAYMENT,
      gatewayProvider: "wallet",
      amount: walletAmount,
      taxAmount: 0,
      totalAmount: walletAmount,
      status: PAYMENT_STATUS.PAID,
      paidAt: new Date(),
      referenceType: "order",
      referenceId: order.id,
      metadataJson: { source: "wallet" },
    });

    await creditWallet(client, {
      userId: store.owner_user_id,
      amount: order.store_payout_amount,
      transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
      referenceType: "order",
      referenceId: order.id,
      note: `Store payout captured for order ${order.order_number}`,
      lockedUntil: addWorkingDays(new Date(), ESCROW_WORKING_DAYS),
    });
  }

  if (gatewayAmount > 0) {
    await createPaymentRecord(client, {
      orderId: order.id,
      userId: actor.profile.id,
      storeId: input.storeId,
      paymentPurpose: PAYMENT_PURPOSE.ORDER_PAYMENT,
      gatewayProvider: hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink ? "razorpay" : input.paymentMethod,
      gatewayTxnId: input.gatewayPaymentId ?? null,
      amount: gatewayAmount,
      taxAmount: 0,
      totalAmount: gatewayAmount,
      status: hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PENDING,
      paidAt: hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink ? new Date() : null,
      referenceType: "order",
      referenceId: order.id,
      metadataJson: {
        source: hasVerifiedGatewayPayment
          ? (verifiedGatewayTransfer ? "razorpay_route" : "razorpay_platform_hold")
          : hasPaidGatewayPaymentLink
            ? "razorpay_payment_link"
          : "gateway",
        gatewayOrderId: input.gatewayOrderId ?? null,
        gatewayPaymentLinkId: input.gatewayPaymentLinkId ?? null,
        gatewayTransferId: verifiedGatewayTransfer?.id ?? input.gatewayTransferId ?? null,
        gatewayTransferStatus: verifiedGatewayTransfer?.status ?? input.gatewayTransferStatus ?? null,
      },
    });

    if (hasVerifiedGatewayPayment && !verifiedGatewayTransfer) {
      await creditWallet(client, {
        userId: store.owner_user_id,
        amount: order.store_payout_amount,
        transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
        referenceType: "order",
        referenceId: order.id,
        note: `Platform-held Razorpay payout captured for order ${order.order_number}`,
        lockedUntil: addWorkingDays(new Date(), ESCROW_WORKING_DAYS),
      });
    }
  }

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "order",
    entityId: order.id,
    action: "order.placed",
    before: null,
    after: order,
  });

  await notifyOrderPlaced({ order, storeOwnerId: store.owner_user_id || store.owner_id });
  if (actor.profile.phone) {
    void sendOrderConfirmation({
      phone: actor.profile.phone,
      order,
      items: orderItems.map((item) => ({
        name: item.product.name,
        quantity: item.quantity,
        price: item.product.price,
      })),
      storeName: store.business_name,
    }).catch((error) => {
      console.warn("[whatsapp] order confirmation failed", error?.message || error);
    });
  }

  return order;
}

export async function previewReorder(client, { actor, orderId }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.ONE_TAP_REORDER_ENABLED],
    "One-tap reorder is not enabled yet.",
    404,
    "REORDER_DISABLED",
  );

  const originalResult = await client.query(
    `
      select id, store_id, address_id
      from orders
      where id=$1
        and user_id=$2
        and deleted_at is null
        and status='delivered'
      limit 1
    `,
    [orderId, actor.profile.id],
  );

  if (!originalResult.rowCount) {
    throw new AppError("Delivered order not found for reorder.", 404, "ORDER_NOT_FOUND");
  }

  const itemResult = await client.query(
    `
      select
        oi.product_id,
        oi.quantity,
        p.name,
        p.price,
        p.stock_qty,
        p.is_active,
        p.deleted_at
      from order_items oi
      left join products p on p.id = oi.product_id
      where oi.order_id=$1
      order by oi.created_at asc
    `,
    [orderId],
  );

  const items = [];
  const unavailableItems = [];
  for (const item of itemResult.rows) {
    if (!item.product_id || item.deleted_at || !item.is_active) {
      unavailableItems.push(item);
    } else {
      items.push({ productId: item.product_id, quantity: Number(item.quantity) });
    }
  }

  return {
    storeId: originalResult.rows[0].store_id,
    addressId: originalResult.rows[0].address_id,
    items,
    unavailableItems,
  };
}

export async function listOrders(client, { filters = {} }) {
  const { page, limit, offset } = parsePagination(filters, { defaultLimit: 20, maxLimit: 50 });
  if (filters.deliveryPartnerUserId) {
    const scope = filters.scope || "available";
    let queryText = "";
    let queryParams = [filters.deliveryPartnerUserId];

    if (scope === "assigned") {
      queryText = `
        with rider as (
          select id
          from delivery_partners
          where user_id = $1
          limit 1
        )
        select
          o.*,
          p.full_name as delivery_partner_name,
          p.phone as delivery_partner_phone
        from orders o
        join rider r on o.delivery_partner_id = r.id
        join delivery_partners dp on dp.id = o.delivery_partner_id
        join profiles p on p.id = dp.user_id
        where o.deleted_at is null
          and o.status = any($2::text[])
        order by o.created_at desc
        limit $3 offset $4
      `;
      queryParams.push([ORDER_STATUS.READY_FOR_PICKUP, ORDER_STATUS.OUT_FOR_DELIVERY]);
      queryParams.push(limit, offset);
    } else if (scope === "completed") {
      queryText = `
        with rider as (
          select id
          from delivery_partners
          where user_id = $1
          limit 1
        )
        select
          o.*,
          p.full_name as delivery_partner_name,
          p.phone as delivery_partner_phone
        from orders o
        join rider r on o.delivery_partner_id = r.id
        join delivery_partners dp on dp.id = o.delivery_partner_id
        join profiles p on p.id = dp.user_id
        where o.deleted_at is null
          and o.status = any($2::text[])
        order by o.delivered_at desc nulls last, o.delivery_failed_at desc nulls last, o.created_at desc
        limit $3 offset $4
      `;
      queryParams.push([ORDER_STATUS.DELIVERED, ORDER_STATUS.DELIVERY_FAILED]);
      queryParams.push(limit, offset);
    } else {
      queryText = `
        select
          o.*,
          p.full_name as delivery_partner_name,
          p.phone as delivery_partner_phone
        from orders o
        left join delivery_partners dp on dp.id = o.delivery_partner_id
        left join profiles p on p.id = dp.user_id
        where o.deleted_at is null
          and o.delivery_partner_id is null
          and o.status = $1
        order by o.created_at desc
        limit $2 offset $3
      `;
      queryParams = [ORDER_STATUS.READY_FOR_PICKUP, limit, offset];
    }

    const [result, totalResult] = await Promise.all([
      client.query(queryText, queryParams),
      scope === "assigned"
        ? client.query(
            `
              with rider as (
                select id from delivery_partners where user_id = $1 limit 1
              )
              select count(*)::int as total
              from orders o
              join rider r on o.delivery_partner_id = r.id
              where o.deleted_at is null
                and o.status = any($2::text[])
            `,
            [filters.deliveryPartnerUserId, [ORDER_STATUS.READY_FOR_PICKUP, ORDER_STATUS.OUT_FOR_DELIVERY]],
          )
        : scope === "completed"
          ? client.query(
              `
                with rider as (
                  select id from delivery_partners where user_id = $1 limit 1
                )
                select count(*)::int as total
                from orders o
                join rider r on o.delivery_partner_id = r.id
                where o.deleted_at is null
                  and o.status = any($2::text[])
              `,
              [filters.deliveryPartnerUserId, [ORDER_STATUS.DELIVERED, ORDER_STATUS.DELIVERY_FAILED]],
            )
          : client.query(
              `
                select count(*)::int as total
                from orders o
                where o.deleted_at is null
                  and o.delivery_partner_id is null
                  and o.status = $1
              `,
              [ORDER_STATUS.READY_FOR_PICKUP],
            ),
    ]);

    return paginationEnvelope({
      data: result.rows,
      page,
      limit,
      total: Number(totalResult.rows[0]?.total || 0),
    });
  }

  const businessConfig = await loadBusinessConfig(client);
  if (businessConfig.featureFlags[FEATURE_FLAGS.CURSOR_ORDER_PAGINATION_ENABLED] && filters.cursor) {
    const cursorDate = new Date(filters.cursor);
    const cursorIsValid = !Number.isNaN(cursorDate.getTime());
    const cursorResult = await client.query(
      `
        select
          o.*,
          p.full_name as delivery_partner_name,
          p.phone as delivery_partner_phone,
          customer_profile.full_name as customer_name,
          customer_profile.phone as customer_phone
        from orders o
        left join delivery_partners dp on dp.id = o.delivery_partner_id
        left join profiles p on p.id = dp.user_id
        left join profiles customer_profile on customer_profile.id = o.user_id
        where o.deleted_at is null
          and ($1::uuid is null or o.user_id = $1)
          and ($2::uuid is null or o.store_id = $2)
          and ($3::text is null or o.status = $3)
          and ($4::timestamptz is null or o.created_at < $4)
        order by o.created_at desc
        limit $5
      `,
      [
        filters.userId ?? null,
        filters.storeId ?? null,
        filters.status ?? null,
        cursorIsValid ? cursorDate.toISOString() : null,
        limit + 1,
      ],
    );
    const rows = cursorResult.rows.slice(0, limit);
    const nextCursor = cursorResult.rows.length > limit
      ? cursorResult.rows[limit - 1]?.created_at
      : null;

    return {
      data: rows,
      pagination: {
        page,
        limit,
        total: null,
        hasMore: Boolean(nextCursor),
        nextCursor,
      },
    };
  }

  const [result, totalResult] = await Promise.all([
    client.query(
    `
      select
        o.*,
        p.full_name as delivery_partner_name,
        p.phone as delivery_partner_phone,
        customer_profile.full_name as customer_name,
        customer_profile.phone as customer_phone
      from orders
      o
      left join delivery_partners dp on dp.id = o.delivery_partner_id
      left join profiles p on p.id = dp.user_id
      left join profiles customer_profile on customer_profile.id = o.user_id
      where o.deleted_at is null
        and ($1::uuid is null or o.user_id = $1)
        and ($2::uuid is null or o.store_id = $2)
        and ($3::text is null or o.status = $3)
      order by o.created_at desc
      limit $4 offset $5
    `,
      [filters.userId ?? null, filters.storeId ?? null, filters.status ?? null, limit, offset],
    ),
    client.query(
      `
        select count(*)::int as total
        from orders o
        where o.deleted_at is null
          and ($1::uuid is null or o.user_id = $1)
          and ($2::uuid is null or o.store_id = $2)
          and ($3::text is null or o.status = $3)
      `,
      [filters.userId ?? null, filters.storeId ?? null, filters.status ?? null],
    ),
  ]);

  return paginationEnvelope({
    data: result.rows,
    page,
    limit,
    total: Number(totalResult.rows[0]?.total || 0),
  });
}

export async function addOrderComment(client, { actor, orderId, message }) {
  const result = await client.query(
    `
      insert into order_comments (order_id, author_user_id, message)
      values ($1, $2, $3)
      returning *
    `,
    [orderId, actor.profile.id, message],
  );

  return result.rows[0];
}

export async function updateOrderStatus(
  client,
  { actor, orderId, status, note },
) {
  const existing = await client.query(
    `
      select
        o.*,
        customer_profile.phone as customer_phone,
        customer_profile.full_name as customer_name,
        s.business_name as store_name
      from orders o
	      left join profiles customer_profile on customer_profile.id = o.user_id
	      left join stores s on s.id = o.store_id
	      where o.id = $1
	      for update of o
	    `,
    [orderId],
  );
	  if (!existing.rowCount) {
	    throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
	  }
	  const currentOrder = existing.rows[0];

  if (actor.profile.default_role === ROLES.CUSTOMER) {
    if (currentOrder.user_id !== actor.profile.id) {
      throw new AppError("You can only update your own orders.", 403, "ORDER_FORBIDDEN");
    }
    if (status !== ORDER_STATUS.CANCELLED) {
      throw new AppError("Customers can only request cancellation from this endpoint.", 403, "ORDER_STATUS_FORBIDDEN");
    }
    if (currentOrder.status !== ORDER_STATUS.PENDING) {
      throw new AppError("Only pending orders can be cancelled from the customer app. Please raise a dispute or contact support.", 409, "ORDER_CANCEL_WINDOW_CLOSED");
    }
    if (currentOrder.payment_status === PAYMENT_STATUS.PAID) {
      await refundCustomerAndReversePayout(client, currentOrder, "Refund for customer cancellation");
    }
  }

  if (
    [ORDER_STATUS.OUT_FOR_DELIVERY, "picked_up", "in_transit"].includes(status) &&
    !currentOrder.pickup_proof_url &&
    !currentOrder.pickup_photo_url
  ) {
    throw new AppError(
      "You must upload the Proof of Provision before confirming pickup.",
      400,
      "PICKUP_PROOF_REQUIRED",
    );
  }

  if (status === ORDER_STATUS.DELIVERED) {
    if (!currentOrder.delivery_proof_url && !currentOrder.dropoff_photo_url) {
      throw new AppError(
        "You must upload the Proof of Provision before confirming delivery.",
        400,
        "DELIVERY_PROOF_REQUIRED",
      );
    }
    await validateDeliveryCompletion(client, orderId);
  }

	  if (status === ORDER_STATUS.DELIVERY_FAILED) {
    if (currentOrder.status !== ORDER_STATUS.OUT_FOR_DELIVERY) {
      throw new AppError(
        "Delivery can only be marked as failed when it is out for delivery.",
        400,
        "INVALID_STATUS_TRANSITION",
      );
    }
	    await refundCustomerAndReversePayout(client, currentOrder, "Refund for failed delivery");
	  }

  let deliveryPartnerId = existing.rows[0].delivery_partner_id;
  let effectiveNote = note ?? null;
  if (actor.profile.default_role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    const partnerResult = await client.query(
      `select id from delivery_partners where user_id = $1 and status = 'approved'`,
      [actor.profile.id]
    );
    if (!partnerResult.rowCount) {
      throw new AppError(
        "Your delivery partner account is not active. Contact admin.",
        403,
        "DELIVERY_PARTNER_NOT_APPROVED",
      );
    }
    deliveryPartnerId = partnerResult.rows[0].id || deliveryPartnerId;
    await assertNotBlocklisted("DELIVERY_PARTNER", deliveryPartnerId);
    if (currentOrder.delivery_partner_id && currentOrder.delivery_partner_id !== deliveryPartnerId) {
      throw new AppError(
        "This order is assigned to another delivery partner.",
        403,
        "ORDER_ASSIGNED_TO_ANOTHER_PARTNER",
      );
    }
    if (!currentOrder.delivery_partner_id) {
      const canClaimReadyPickup =
        currentOrder.status === ORDER_STATUS.READY_FOR_PICKUP &&
        status === ORDER_STATUS.OUT_FOR_DELIVERY;
      if (!canClaimReadyPickup) {
        throw new AppError(
          "This order is not assigned to this delivery partner.",
          403,
          "ORDER_NOT_ASSIGNED",
        );
      }
    }
  }

  if (
    !deliveryPartnerId &&
    (actor.profile.default_role === ROLES.STORE_OWNER ||
      actor.profile.default_role === ROLES.ADMIN) &&
    status === ORDER_STATUS.READY_FOR_PICKUP
  ) {
    const nearestPartner = await assignNearestAvailablePartner(client, existing.rows[0]);
    if (nearestPartner?.id) {
      deliveryPartnerId = nearestPartner.id;
      await client.query(
        `
          update delivery_partners
          set is_available = false,
              updated_at = now()
          where id = $1
        `,
        [nearestPartner.id],
      );
      effectiveNote =
        effectiveNote ||
        `Nearest available rider assigned: ${nearestPartner.full_name || "BlipOut Rider"} (${Number(nearestPartner.estimated_distance_km || 0).toFixed(1)} km estimated distance).`;
    }
  }

  const result = await client.query(
    `
      update orders
      set
        status = $2,
        delivery_partner_id = coalesce($3, delivery_partner_id),
        delivered_at = case when $2 = 'delivered' then now() else delivered_at end,
        delivery_failed_at = case when $2 = 'delivery_failed' then now() else delivery_failed_at end,
        updated_at = now()
      where id = $1
      returning *
    `,
    [orderId, status, deliveryPartnerId],
  );

  await client.query(
    `
      insert into order_status_history (order_id, status, note, changed_by)
      values ($1, $2, $3, $4)
    `,
    [orderId, status, effectiveNote, actor.profile.id],
  );

  await notifyOrderStatus({
    order: result.rows[0],
    customerId: result.rows[0].user_id,
    status,
  });

  if (currentOrder.customer_phone) {
    const customerName = currentOrder.customer_name?.split(" ")[0] || "there";
    const orderNumber = result.rows[0].order_number;
    const statusNotification =
      status === ORDER_STATUS.CONFIRMED
        ? notifyWhatsAppOrderConfirmed({
            phone: currentOrder.customer_phone,
            customerName,
            orderNumber,
          })
        : status === ORDER_STATUS.OUT_FOR_DELIVERY
          ? notifyWhatsAppOutForDelivery({
              phone: currentOrder.customer_phone,
              orderNumber,
              eta: "soon",
            })
          : status === ORDER_STATUS.DELIVERED
            ? notifyWhatsAppOrderDelivered({
                phone: currentOrder.customer_phone,
                customerName,
                orderNumber,
              })
            : status === ORDER_STATUS.CANCELLED
              ? notifyWhatsAppOrderCancelled({
                  phone: currentOrder.customer_phone,
                  customerName,
                  orderNumber,
                })
              : sendOrderStatusUpdate({
                  phone: currentOrder.customer_phone,
                  orderNumber,
                  status,
                  storeName: currentOrder.store_name || "BlipOut Store",
                });

    void statusNotification.catch((error) => {
      console.warn("[whatsapp] order status update failed", error?.message || error);
    });

    if (status === ORDER_STATUS.DELIVERED) {
      void enqueueReviewRequest({
        phone: currentOrder.customer_phone,
        customerName,
        orderId,
        orderNumber,
      }).catch((error) => {
        console.warn("[whatsapp] review request enqueue failed", error?.message || error);
      });
    }
  }

  if (status === ORDER_STATUS.READY_FOR_PICKUP && deliveryPartnerId) {
    const riderResult = await client.query(
      "select user_id from delivery_partners where id=$1",
      [deliveryPartnerId],
    );
    if (riderResult.rows[0]?.user_id) {
      await notifyRiderAvailable({
        riderId: riderResult.rows[0].user_id,
        order: result.rows[0],
      });
    }
  }

  return result.rows[0];
}
