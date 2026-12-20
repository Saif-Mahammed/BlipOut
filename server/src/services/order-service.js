import crypto from "crypto";

import {
  FEATURE_FLAGS,
  ORDER_STATUS,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  WALLET_TRANSACTION_TYPE,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import {
  canProductBePublic,
  canStoreBePublic,
} from "./fee-service.js";
import { createPaymentRecord } from "./payment-service.js";
import { calculateProductTax, calculateServiceTax } from "./tax-service.js";
import { debitWallet, refundToWallet } from "./wallet-service.js";
import { recordCouponUse, validateCouponById } from "./coupon-service.js";
import {
  calculateConvenienceFee,
} from "./pricing-service.js";
import { assertNotBlocklisted } from "./blocklist-service.js";
import { getConfigBoolean } from "./platform-config-service.js";
import {
  calculateVendorEarnings,
  getCommissionRateForVendor,
  normalizeVendorTypeForSnapshot,
} from "./vendor-service.js";
import { ROLES } from "../config/constants.js";
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError, assertCondition } from "../utils/app-error.js";
import { paginationEnvelope, parsePagination } from "../utils/pagination.js";
import {
  notifyOrderPlaced,
  notifyOrderStatus,
  notifyLifecycle,
} from "./notification-service.js";
import {
  assertRazorpayOrderContext,
  createRazorpayTransferReversal,
  createRazorpayRefund,
  fetchPaidRazorpayPaymentLink,
  fetchPaidRazorpayOrder,
  listRazorpayTransferReversals,
  verifyRazorpaySignature,
} from "./razorpay-service.js";
import { assertSellerStoreVerified } from "./seller-kyc-service.js";
import { issueDeliveryOtp, matchesDeliveryOtp, readDeliveryOtp } from "./delivery-otp-service.js";
import {
  sendOrderConfirmation,
  sendOrderStatusUpdate,
  notifyOrderConfirmed as notifyWhatsAppOrderConfirmed,
  notifyOrderCancelled as notifyWhatsAppOrderCancelled,
} from "./whatsapp-service.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export function calculateRefundableOrderAmount(order) {
  const grandTotal = Number(order.grand_total || 0);
  const nonRefundableFees = Number(order.convenience_fee || 0) + Number(order.platform_fee || 0);
  return roundMoney(Math.max(0, grandTotal - nonRefundableFees));
}

function wasStorePayoutCreditedToWallet(order) {
  if (order.protection_state && order.protection_state !== "CREATED") return false;
  if (Number(order.paid_via_wallet_amount || 0) > 0) return true;

  const metadata = order.gateway_metadata_json || {};
  return metadata.source === "razorpay_platform_hold";
}

export async function refundCustomerAndReversePayout(
  client,
  order,
  reason,
  operationKey = `order_${order.id}`,
  { reverseAllTransfers = false, fullRefund = false, refundAmount = null } = {},
) {
  const lockedOrderResult = await client.query(
    "select * from orders where id = $1 for update",
    [order.id],
  );
  const currentOrder = lockedOrderResult.rows[0];
  if (!currentOrder) {
    throw new AppError("Order not found while processing refund.", 404, "ORDER_NOT_FOUND");
  }

  const priorOperation = await client.query("select * from refund_operations where operation_key=$1 for update", [operationKey]);
  if (priorOperation.rows[0]?.status === "completed") {
    return { duplicate: true, refundedAmount: roundMoney(priorOperation.rows[0].amount), gatewayRefundId: priorOperation.rows[0].gateway_refund_id };
  }

  const priorRefunds = await client.query(
    `select
       coalesce(sum(case when gateway_provider = 'razorpay' then total_amount else 0 end), 0) as gateway_refunded,
       coalesce(sum(case when gateway_provider = 'wallet' then total_amount else 0 end), 0) as wallet_refunded
     from payments
     where order_id = $1
       and payment_purpose in ($2, $3)
       and status in ($4, $5)`,
    [
      order.id,
      PAYMENT_PURPOSE.ORDER_REFUND,
      PAYMENT_PURPOSE.WALLET_REFUND,
      PAYMENT_STATUS.PAID,
      PAYMENT_STATUS.REFUNDED,
    ],
  );
  const gatewayRefunded = Number(priorRefunds.rows[0]?.gateway_refunded || 0);
  const walletRefunded = Number(priorRefunds.rows[0]?.wallet_refunded || 0);
  const refundBase = calculateRefundableOrderAmount(currentOrder);
  const remainingRefundable = roundMoney(Math.max(0, refundBase - gatewayRefunded - walletRefunded));
  if (remainingRefundable <= 0) return { duplicate: true, refundedAmount: 0 };
  const requestedRefund = refundAmount == null ? remainingRefundable : Number(refundAmount);
  if (!Number.isFinite(requestedRefund) || requestedRefund <= 0 || requestedRefund > remainingRefundable) {
    throw new AppError("The requested refund is outside the remaining refundable amount.", 400, "REFUND_AMOUNT_INVALID");
  }
  const refundableAmount = roundMoney(requestedRefund);
  if (refundableAmount <= 0) {
    return { duplicate: true, refundedAmount: 0 };
  }

  await client.query(
    `insert into refund_operations (operation_key, order_id, source_type, source_id, amount)
     values ($1, $2, $3, $4, $5)
     on conflict (operation_key) do nothing`,
    [operationKey, order.id, operationKey.split("_")[0], operationKey.slice(operationKey.indexOf("_") + 1), refundableAmount],
  );
  const operationResult = await client.query(
    "select * from refund_operations where operation_key = $1 for update",
    [operationKey],
  );
  const operation = operationResult.rows[0];
  if (operation.status === "completed") {
    assertCondition(
      roundMoney(operation.amount) === refundableAmount,
      "The refund retry amount does not match the original refund.",
      409,
      "REFUND_IDEMPOTENCY_CONFLICT",
    );
    return { duplicate: true, refundedAmount: roundMoney(operation.amount) };
  }

  const gatewayRemaining = roundMoney(
    Math.max(0, Number(currentOrder.paid_via_gateway_amount || 0) - gatewayRefunded),
  );
  const gatewayRefundAmount = roundMoney(Math.min(refundableAmount, gatewayRemaining));
  let walletRefundAmount = roundMoney(refundableAmount - gatewayRefundAmount);
  let gatewayRefundId = null;

  if (gatewayRefundAmount > 0) {
    const gatewayPayment = await findRefundableRazorpayPayment(client, currentOrder.id);
    if (gatewayPayment?.gateway_txn_id?.startsWith("pay_")) {
      try {
        if (reverseAllTransfers && currentOrder.gateway_transfer_id) {
          const transferId = currentOrder.gateway_transfer_id;
          const transferAmountPaise = Math.round(Number(
            currentOrder.gateway_metadata_json?.transferAmount || currentOrder.store_payout_amount || 0,
          ) * (currentOrder.gateway_metadata_json?.transferAmount ? 1 : 100));
          const desiredReversalPaise = fullRefund
            ? transferAmountPaise
            : Math.min(transferAmountPaise, Math.round(
              transferAmountPaise * gatewayRefundAmount / Math.max(Number(currentOrder.paid_via_gateway_amount || 0), 0.01),
            ));
          if (desiredReversalPaise >= 100) {
            const reversals = await listRazorpayTransferReversals(transferId);
            const operationReversal = reversals.find((entry) => entry.notes?.operationKey === operationKey);
            if (operationReversal) {
              assertCondition(
                Number(operationReversal.amount) === desiredReversalPaise,
                "The transfer reversal retry does not match its original amount.",
                409,
                "TRANSFER_REVERSAL_IDEMPOTENCY_CONFLICT",
              );
            } else {
              const alreadyReversedPaise = reversals.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
              assertCondition(
                alreadyReversedPaise + desiredReversalPaise <= transferAmountPaise,
                "The seller transfer does not have enough unreversed balance for this refund.",
                409,
                "TRANSFER_REVERSAL_EXCEEDS_BALANCE",
              );
              await createRazorpayTransferReversal(transferId, desiredReversalPaise, operationKey);
            }
          }
        }
        const providerIdempotencyKey = `blipout_refund_${crypto.createHash("sha256").update(operationKey).digest("hex").slice(0, 32)}`;
        const refund = await createRazorpayRefund(gatewayPayment.gateway_txn_id, {
          amount: Math.round(gatewayRefundAmount * 100),
          notes: {
            order_id: currentOrder.id,
            order_number: currentOrder.order_number,
            reason,
          policy: fullRefund ? "Full order refund for seller service-level failure." : "Refund excludes only platform convenience fee.",
          },
        }, { idempotencyKey: providerIdempotencyKey });
        gatewayRefundId = refund.id;

        await createPaymentRecord(client, {
          orderId: currentOrder.id,
          userId: currentOrder.user_id,
          storeId: currentOrder.store_id,
          paymentPurpose: PAYMENT_PURPOSE.ORDER_REFUND,
          gatewayProvider: "razorpay",
          gatewayTxnId: refund.id,
          amount: gatewayRefundAmount,
          taxAmount: 0,
          totalAmount: gatewayRefundAmount,
          status: PAYMENT_STATUS.REFUNDED,
          paidAt: new Date(),
          referenceType: "order",
          referenceId: currentOrder.id,
          metadataJson: {
            source: "razorpay_refund",
            originalPaymentId: gatewayPayment.gateway_txn_id,
            refundId: refund.id,
            reason,
          },
        });
      } catch (error) {
        if (fullRefund || error?.code === "RAZORPAY_REFUND_UNCERTAIN") {
          throw error;
        }
        walletRefundAmount = roundMoney(walletRefundAmount + gatewayRefundAmount);
        console.warn("[orders] Razorpay refund failed; falling back to wallet refund", {
          orderId: currentOrder.id,
          paymentId: gatewayPayment.gateway_txn_id,
          code: error?.code,
        });
      }
    } else {
      if (fullRefund) {
        throw new AppError("Razorpay payment could not be identified for the required full refund.", 503, "RAZORPAY_PAYMENT_REFUND_UNAVAILABLE");
      }
      walletRefundAmount = roundMoney(walletRefundAmount + gatewayRefundAmount);
    }
  }

  if (walletRefundAmount > 0) {
    await refundToWallet(client, {
      orderId: currentOrder.id,
      userId: currentOrder.user_id,
      storeId: currentOrder.store_id,
      amount: walletRefundAmount,
      referenceType: "order",
      referenceId: currentOrder.id,
      note: `${reason} — refundable amount excludes only the platform convenience fee for order ${currentOrder.order_number}`,
    });
  }

  const storePayout = Number(currentOrder.store_payout_amount || 0);
  if (storePayout > 0 && wasStorePayoutCreditedToWallet(currentOrder)) {
    const storeResult = await client.query(
      "select owner_user_id from stores where id = $1",
      [currentOrder.store_id],
    );
    if (storeResult.rows[0]?.owner_user_id) {
      await debitWallet(client, {
        userId: storeResult.rows[0].owner_user_id,
        amount: storePayout,
        transactionType: WALLET_TRANSACTION_TYPE.REFUND,
        referenceType: "order",
        referenceId: currentOrder.id,
        note: `Payout reversed — ${reason.toLowerCase()} on order ${currentOrder.order_number}`,
      });
    }
  }

  await client.query(
    `update refund_operations
     set status = 'completed', gateway_refund_id = $2, completed_at = now()
     where operation_key = $1`,
    [operationKey, gatewayRefundId],
  );
  return { duplicate: false, refundedAmount: refundableAmount, gatewayRefundId };
}

async function findRefundableRazorpayPayment(client, orderId) {
  const result = await client.query(
    `
      select coalesce(p.gateway_txn_id, m.gateway_payment_id) as gateway_txn_id,
             p.metadata_json, p.total_amount, p.paid_at, p.created_at
      from payments p
      join orders o on o.id = p.order_id
      left join multi_store_checkout_sessions m
        on o.id = any(m.order_ids) and m.status = 'paid'
      where p.order_id = $1
        and p.payment_purpose = $2
        and p.gateway_provider = 'razorpay'
        and p.status = $3
        and coalesce(p.gateway_txn_id, m.gateway_payment_id) is not null
      order by p.paid_at desc nulls last, p.created_at desc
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

  if (!input.fulfillmentType || input.fulfillmentType === "pickup") {
    assertCondition(
      businessConfig.featureFlags[FEATURE_FLAGS.STORE_PICKUP_ENABLED],
      "Store pickup is not enabled yet.",
      404,
      "STORE_PICKUP_DISABLED",
    );
  }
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

function resolveFulfillmentType(store, requestedType, platformDeliveryEnabled) {
  const fulfillmentType = requestedType === "delivery"
    ? "store_delivery"
    : requestedType || "pickup";
  if (fulfillmentType === "store_delivery" && (!platformDeliveryEnabled || store.self_delivery_enabled !== true)) {
    throw new AppError(
      "This store has not opted in to arranging its own delivery. Choose pickup instead.",
      409,
      "STORE_DELIVERY_NOT_ENABLED",
    );
  }
  return fulfillmentType;
}

async function resolveOrderAddress(client, { actor, input, store, fulfillmentType }) {
  if (input.addressId) {
    const selected = await client.query(
      "select id from user_addresses where id=$1 and user_id=$2 and deleted_at is null limit 1",
      [input.addressId, actor.profile.id],
    );
    if (!selected.rowCount) {
      throw new AppError("Choose a saved address that belongs to your account.", 400, "ORDER_ADDRESS_INVALID");
    }
    return selected.rows[0].id;
  }

  const existing = await client.query(
    `select id from user_addresses
     where user_id=$1 and deleted_at is null
     order by is_default desc, created_at asc limit 1`,
    [actor.profile.id],
  );
  if (existing.rowCount && !input.deliveryAddress) return existing.rows[0].id;

  const deliveryAddress = input.deliveryAddress || {};
  if (fulfillmentType === "store_delivery" && !deliveryAddress.label) {
    throw new AppError("Choose a store delivery location before placing this order.", 400, "ORDER_ADDRESS_REQUIRED");
  }
  const label = String(deliveryAddress.label || store.address_line_1 || store.business_name).trim().slice(0, 500);
  const latitude = Number.isFinite(Number(deliveryAddress.lat)) ? Number(deliveryAddress.lat) : null;
  const longitude = Number.isFinite(Number(deliveryAddress.lng)) ? Number(deliveryAddress.lng) : null;
  const created = await client.query(
    `insert into user_addresses (
       user_id, label, address_line_1, locality, city, state, pincode,
       latitude, longitude, is_default
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,false)
     returning id`,
    [
      actor.profile.id,
      fulfillmentType === "store_delivery" ? "Store-managed delivery location" : "Order location",
      label,
      deliveryAddress.locality || store.locality_name || store.city || "Locality",
      deliveryAddress.city || store.city || "City",
      deliveryAddress.state || store.state || "State",
      deliveryAddress.pincode || store.pincode || "000000",
      latitude,
      longitude,
    ],
  );
  return created.rows[0].id;
}

function noPlatformDeliveryQuote() {
  return {
    distanceMeters: 0,
    deliveryUnitMeters: 0,
    deliveryUnitPrice: 0,
    rawDeliveryFee: 0,
    finalDeliveryFee: 0,
    deliveryFeeCapAmount: 0,
  };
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

  const deliveryQuote = noPlatformDeliveryQuote();
  const fulfillmentType = resolveFulfillmentType(
    store,
    input.fulfillmentType,
    await getConfigBoolean("store_delivery_enabled", true),
  );
  const deliveryFee = 0;
  const tipAmount = fulfillmentType === "pickup" ? roundMoney(Number(input.tipAmountPaise || 0) / 100) : 0;
  const convenienceFee = await calculateConvenienceFee(subtotal);
  const deliveryPartnerPayout = 0;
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
    legalDisclosure: {
      legalBusinessName: store.legal_name || store.business_name,
      registeredAddress: [store.address_line_1, store.address_line_2, store.locality_name, store.city, store.state, store.pincode].filter(Boolean).join(", "),
      customerCarePhone: store.support_phone || store.phone || null,
      customerCareEmail: store.support_email || store.email || null,
      returnPolicy: store.return_policy || "Return and cancellation terms can be confirmed with the store once your order is placed.",
      fulfillmentTerms: "The independent store handles preparation and any pickup or delivery it chooses to offer.",
    },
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

export async function placeOrder(client, { actor, input, verifiedGatewayPayment = null }) {
  const businessConfig = await loadBusinessConfig(client);
  assertOptionalCheckoutFeatures({ businessConfig, input });
  const store = await loadStore(client, input.storeId);
  if (store.kyc_status !== "VERIFIED" || store.onboarding_status !== "approved" || store.is_blocklisted) {
    throw new AppError("This store is not verified for orders.", 403, "SELLER_KYC_REQUIRED");
  }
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

  const deliveryQuote = noPlatformDeliveryQuote();
  const fulfillmentType = resolveFulfillmentType(
    store,
    input.fulfillmentType,
    await getConfigBoolean("store_delivery_enabled", true),
  );
  const orderAddressId = await resolveOrderAddress(client, { actor, input, store, fulfillmentType });
  const deliveryFee = 0;
  const tipAmountPaise = fulfillmentType === "pickup" ? Number(input.tipAmountPaise || 0) : 0;
  const tipAmount = roundMoney(tipAmountPaise / 100);
  const convenienceFee = await calculateConvenienceFee(subtotal);
  const deliveryPartnerPayout = 0;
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
  const checkoutPaid = walletAmount > 0 || (gatewayAmount > 0 && (hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink));
  const deliveryOtp = checkoutPaid ? issueDeliveryOtp() : null;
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
      let razorpayOrder;
      if (verifiedGatewayPayment) {
        razorpayOrder = verifiedGatewayPayment.order;
        assertCondition(
          verifiedGatewayPayment.checkoutSessionId &&
            razorpayOrder?.notes?.checkoutSessionId === verifiedGatewayPayment.checkoutSessionId &&
            String(razorpayOrder?.notes?.userId) === String(actor.profile.id) &&
            String(razorpayOrder?.notes?.storeIds || "").split(",").includes(String(input.storeId)),
          "Payment does not match this store checkout.",
          409,
          "CHECKOUT_SESSION_MISMATCH",
        );
        verifiedGatewayTransfer = verifiedGatewayPayment.transfersByStoreId?.[String(input.storeId)] || null;
      } else {
        verifyRazorpaySignature({
          razorpayOrderId: input.gatewayOrderId,
          razorpayPaymentId: input.gatewayPaymentId,
          razorpaySignature: input.gatewaySignature,
        });
        razorpayOrder = await fetchPaidRazorpayOrder(input.gatewayOrderId);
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
        verifiedGatewayTransfer = razorpayOrder.transfers?.[0] || null;
      }
      assertCondition(
        Number(razorpayOrder.amount) >= Math.round(gatewayAmount * 100),
        "Payment amount is less than the order total.",
        400,
        "PAYMENT_AMOUNT_MISMATCH",
      );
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

    const duplicateGatewayPayment = verifiedGatewayPayment ? { rowCount: 0, rows: [] } : await client.query(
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
      placed_at,
      protection_state
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44, now(), $45
      )
      returning *
    `,
    [
      buildOrderNumber(),
      actor.profile.id,
      input.storeId,
      orderAddressId,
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
      checkoutPaid ? "PAID_HELD" : "CREATED",
    ],
  );

  const order = orderResult.rows[0];
  if (deliveryOtp) {
    await client.query(
      `insert into order_delivery_secrets (order_id, otp_hash, otp_ciphertext)
       values ($1, $2, $3)`,
      [order.id, deliveryOtp.hash, deliveryOtp.ciphertext],
    );
  }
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
    } else {
      await client.query(
        `
          update products
          set stock_qty = greatest(0, stock_qty - $2),
              updated_at = now()
          where id = $1
        `,
        [item.product.id, item.quantity],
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

  }

  if (gatewayAmount > 0) {
    await createPaymentRecord(client, {
      orderId: order.id,
      userId: actor.profile.id,
      storeId: input.storeId,
      paymentPurpose: PAYMENT_PURPOSE.ORDER_PAYMENT,
      gatewayProvider: hasVerifiedGatewayPayment || hasPaidGatewayPaymentLink ? "razorpay" : input.paymentMethod,
      gatewayTxnId: verifiedGatewayPayment && !verifiedGatewayPayment.recordGatewayTxn
        ? null
        : input.gatewayPaymentId ?? null,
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
        checkoutSessionId: verifiedGatewayPayment?.checkoutSessionId ?? null,
      },
    });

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
  if (checkoutPaid) {
    await notifyLifecycle({ userId: order.user_id, storeId: order.store_id, event: "ORDER_PAID_HELD", title: "Payment protected", body: `Payment for order #${order.order_number} is held while the store prepares it.`, metadata: { orderId: order.id } });
  }
  if (deliveryOtp) {
    await notifyLifecycle({ userId: order.user_id, storeId: order.store_id, event: "DELIVERY_OTP_GENERATED", title: "Your handoff code is ready", body: `A one-time handoff code is available in order #${order.order_number}. Share it with the store only when you receive the order.`, metadata: { orderId: order.id } });
  }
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

  return deliveryOtp ? { ...order, deliveryOtp: deliveryOtp.otp } : order;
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
        s.business_name as store_name,
        s.owner_user_id as store_owner_user_id,
        s.self_delivery_enabled,
        s.kyc_status as store_kyc_status,
        s.onboarding_status as store_onboarding_status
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
  const role = actor.profile.default_role;
  const isAdmin = role === ROLES.ADMIN;
  const isStoreOwner = role === ROLES.STORE_OWNER || role === ROLES.THELA_VENDOR;

  if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    throw new AppError("BlipOut no longer manages delivery partner workflows.", 410, "DELIVERY_OPERATIONS_RETIRED");
  }

  if (role === ROLES.CUSTOMER) {
    if (currentOrder.user_id !== actor.profile.id) {
      throw new AppError("You can only update your own orders.", 403, "ORDER_FORBIDDEN");
    }
    if (status !== ORDER_STATUS.CANCELLED) {
      throw new AppError("Customers can only request cancellation from this endpoint.", 403, "ORDER_STATUS_FORBIDDEN");
    }
    if (currentOrder.status !== ORDER_STATUS.PENDING) {
      throw new AppError("This order can no longer be cancelled automatically. Contact the store for help.", 409, "ORDER_CANCEL_WINDOW_CLOSED");
    }
  }

  if (isStoreOwner && !isAdmin && String(currentOrder.store_owner_user_id) !== String(actor.profile.id)) {
    throw new AppError("You do not have access to update this store order.", 403, "ORDER_FORBIDDEN");
  }
  if (isStoreOwner && status !== ORDER_STATUS.CANCELLED) {
    await assertSellerStoreVerified(client, { actor, storeId: currentOrder.store_id });
  }

  if (role !== ROLES.CUSTOMER && !isStoreOwner && !isAdmin) {
    throw new AppError("This account cannot update orders.", 403, "ORDER_STATUS_FORBIDDEN");
  }

  const transitions = {
    [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
    [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.PREPARING, ORDER_STATUS.CANCELLED],
    [ORDER_STATUS.PREPARING]: [ORDER_STATUS.READY_FOR_PICKUP, ORDER_STATUS.CANCELLED],
    [ORDER_STATUS.READY_FOR_PICKUP]: [ORDER_STATUS.STORE_HANDOFF, ORDER_STATUS.CANCELLED],
  };
  if (!transitions[currentOrder.status]?.includes(status)) {
    throw new AppError("That order status change is not allowed.", 409, "INVALID_STATUS_TRANSITION");
  }
  if (status === ORDER_STATUS.STORE_HANDOFF && (
    currentOrder.fulfillment_type !== "store_delivery" || currentOrder.self_delivery_enabled !== true
  )) {
    throw new AppError("Only a store that opted in can take its own delivery handoff.", 409, "STORE_DELIVERY_NOT_ENABLED");
  }
  if (role === ROLES.CUSTOMER && status !== ORDER_STATUS.CANCELLED) {
    throw new AppError("Customers can only cancel eligible orders.", 403, "ORDER_STATUS_FORBIDDEN");
  }
  if (isAdmin && status === ORDER_STATUS.STORE_HANDOFF) {
    throw new AppError("Only the store can confirm that it has taken its own delivery handoff.", 403, "ORDER_STATUS_FORBIDDEN");
  }

  const shouldSetRefundedPaymentStatus = status === ORDER_STATUS.CANCELLED && currentOrder.payment_status === PAYMENT_STATUS.PAID;
  if (shouldSetRefundedPaymentStatus) {
    await refundCustomerAndReversePayout(
      client,
      currentOrder,
      role === ROLES.CUSTOMER ? "Refund for customer cancellation" : "Refund for store cancellation",
      `cancel_${orderId}`,
    );
  }

  const cancellationSource = status === ORDER_STATUS.CANCELLED
    ? (role === ROLES.CUSTOMER ? "customer" : role === ROLES.ADMIN ? "admin" : "store")
    : null;
  const result = await client.query(
    `
      update orders
      set
        status = $2,
        payment_status = case when $5 then $6 else payment_status end,
        protection_state = case
          when $2 = 'confirmed' and protection_state = 'PAID_HELD' then 'SELLER_ACCEPTED'
          when ($2 = 'store_handoff' or ($2 = 'ready_for_pickup' and fulfillment_type = 'pickup'))
            and protection_state = 'SELLER_ACCEPTED' then 'OUT_FOR_DELIVERY'
          when $2 = 'cancelled' and $5 then 'REFUNDED'
          else protection_state
        end,
        seller_accepted_at = case when $2 = 'confirmed' and protection_state = 'PAID_HELD' then now() else seller_accepted_at end,
        dispatched_at = case
          when ($2 = 'store_handoff' or ($2 = 'ready_for_pickup' and fulfillment_type = 'pickup'))
            and protection_state = 'SELLER_ACCEPTED' then now()
          else dispatched_at
        end,
        cancellation_source = coalesce($3, cancellation_source),
        cancellation_reason = case when $2 = 'cancelled' then $4 else cancellation_reason end,
        updated_at = now()
      where id = $1
      returning *
    `,
    [orderId, status, cancellationSource, note || null, shouldSetRefundedPaymentStatus, PAYMENT_STATUS.REFUNDED],
  );

  await client.query(
    `
      insert into order_status_history (order_id, status, note, changed_by)
      values ($1, $2, $3, $4)
    `,
    [orderId, status, note ?? null, actor.profile.id],
  );

  await notifyOrderStatus({
    order: result.rows[0],
    customerId: result.rows[0].user_id,
    status,
  });

  if (currentOrder.customer_phone && status !== ORDER_STATUS.STORE_HANDOFF) {
    const customerName = currentOrder.customer_name?.split(" ")[0] || "there";
    const orderNumber = result.rows[0].order_number;
    const statusNotification =
      status === ORDER_STATUS.CONFIRMED
        ? notifyWhatsAppOrderConfirmed({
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

  }

  return result.rows[0];
}

export async function getBuyerDeliveryOtp(client, { orderId, buyerId }) {
  const result = await client.query(
    `select ods.otp_ciphertext, o.user_id, o.fulfillment_type, o.protection_state
     from orders o join order_delivery_secrets ods on ods.order_id = o.id
     where o.id = $1 and o.user_id = $2 and ods.consumed_at is null`,
    [orderId, buyerId],
  );
  const order = result.rows[0];
  if (!order) return null;
  return { deliveryOtp: readDeliveryOtp(order.otp_ciphertext), protectionState: order.protection_state };
}

export async function verifyDeliveryOtp(client, { actor, orderId, otp }) {
  const result = await client.query(
    `select o.*, s.owner_user_id, dp.user_id as delivery_partner_user_id
     from orders o
     join stores s on s.id = o.store_id
     left join delivery_partners dp on dp.id = o.delivery_partner_id
     where o.id = $1 and o.deleted_at is null
     for update of o`,
    [orderId],
  );
  const order = result.rows[0];
  if (!order) throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  const actorRole = actor?.profile?.default_role;
  const isVerifiedStoreOwner = actorRole === ROLES.STORE_OWNER
    && String(order.owner_user_id) === String(actor.profile.id);
  const isAssignedDeliveryPartner = actorRole === ROLES.LOCAL_MOBILITY_PROVIDER
    && order.delivery_partner_user_id
    && String(order.delivery_partner_user_id) === String(actor.profile.id);
  if (!isVerifiedStoreOwner && !isAssignedDeliveryPartner) {
    throw new AppError("Only this store owner or assigned delivery partner can confirm delivery.", 403, "DELIVERY_OTP_FORBIDDEN");
  }
  if (isVerifiedStoreOwner) {
    await assertSellerStoreVerified(client, { actor, storeId: order.store_id });
  }
  if (order.status === ORDER_STATUS.DELIVERED && order.protection_state === "DELIVERED") {
    return { order, duplicate: true };
  }
  const awaitingConfirmation = order.fulfillment_type === "store_delivery"
    ? [ORDER_STATUS.STORE_HANDOFF, "out_for_delivery"].includes(order.status)
    : order.fulfillment_type === "pickup" && order.status === ORDER_STATUS.READY_FOR_PICKUP;
  if (!awaitingConfirmation || order.protection_state !== "OUT_FOR_DELIVERY") {
    throw new AppError("This order is not awaiting delivery confirmation.", 409, "DELIVERY_NOT_AWAITING_CONFIRMATION");
  }
  const secretResult = await client.query(
    "select otp_hash, attempts, locked_until, consumed_at from order_delivery_secrets where order_id=$1 for update",
    [orderId],
  );
  const secret = secretResult.rows[0];
  if (!secret || secret.consumed_at) {
    throw new AppError("Delivery confirmation is unavailable.", 409, "DELIVERY_OTP_UNAVAILABLE");
  }
  if (Number(secret.attempts) >= 5 || (secret.locked_until && new Date(secret.locked_until) > new Date())) {
    return { locked: true };
  }
  if (!matchesDeliveryOtp(otp, secret.otp_hash)) {
    const attempts = Number(secret.attempts) + 1;
    await client.query(
      `update order_delivery_secrets
       set attempts=$2, locked_until=case when $2 >= 5 then now() + interval '15 minutes' else null end
       where order_id=$1`,
      [orderId, attempts],
    );
    return { invalidOtp: true, locked: attempts >= 5 };
  }
  const bufferMinutes = Math.max(0, Number.parseInt(process.env.ORDER_DISPUTE_BUFFER_MINUTES || "120", 10) || 0);
  await client.query(
    "update order_delivery_secrets set consumed_at=now() where order_id=$1 and consumed_at is null",
    [orderId],
  );
  const expectedStatus = order.fulfillment_type === "store_delivery"
    ? ORDER_STATUS.STORE_HANDOFF
    : ORDER_STATUS.READY_FOR_PICKUP;
  const updated = await client.query(
    `update orders
     set status=$2, protection_state='DELIVERED', delivered_at=now(), delivery_confirmed_at=now(),
         settlement_release_at=now() + ($3 * interval '1 minute'), updated_at=now()
     where id=$1 and status=$4 and protection_state='OUT_FOR_DELIVERY'
     returning *`,
    [orderId, ORDER_STATUS.DELIVERED, bufferMinutes, expectedStatus],
  );
  if (!updated.rowCount) throw new AppError("Delivery state changed concurrently. Reload and try again.", 409, "DELIVERY_STATE_CONFLICT");
  await client.query(
    `insert into order_status_history (order_id, status, note, changed_by)
     values ($1, $2, 'Delivery confirmed with buyer OTP.', $3)`,
    [orderId, ORDER_STATUS.DELIVERED, actor.profile.id],
  );
  await notifyOrderStatus({ order: updated.rows[0], customerId: updated.rows[0].user_id, status: ORDER_STATUS.DELIVERED });
  return { order: updated.rows[0], duplicate: false };
}
