import { createHash, randomUUID } from "node:crypto";
import { withTransaction } from "../db/transaction.js";
import { query } from "../db/pool.js";
import { PAYMENT_PURPOSE, PAYMENT_STATUS } from "../config/constants.js";
import { createPaymentRecord } from "./payment-service.js";
import { placeOrder, previewOrder } from "./order-service.js";
import { recordCriticalError } from "./alert-service.js";
import {
  assertRazorpayOrderContext,
  createRazorpayOrder,
  createRazorpayRefund,
  fetchPaidRazorpayOrder,
  getRazorpayInstance,
  verifyRazorpaySignature,
} from "./razorpay-service.js";
import { AppError, assertCondition } from "../utils/app-error.js";

const MAX_STORES_PER_CHECKOUT = 10;
const MAX_ITEMS_PER_CHECKOUT = 100;

function normalizeCheckoutGroups(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_STORES_PER_CHECKOUT) {
    throw new AppError("Checkout must contain between one and ten stores.", 400, "CHECKOUT_GROUPS_INVALID");
  }

  const seenStores = new Set();
  let itemCount = 0;
  const groups = value.map((group) => {
    const storeId = String(group?.storeId || group?.store_id || "");
    const fulfillmentType = String(group?.fulfillmentType || group?.fulfillment_type || "delivery");
    if (!/^[0-9a-f-]{36}$/i.test(storeId) || seenStores.has(storeId)) {
      throw new AppError("Checkout contains an invalid or repeated store.", 400, "CHECKOUT_STORE_INVALID");
    }
    if (!["delivery", "pickup"].includes(fulfillmentType)) {
      throw new AppError("Checkout has an unsupported fulfillment type.", 400, "CHECKOUT_FULFILLMENT_INVALID");
    }
    seenStores.add(storeId);
    const items = Array.isArray(group.items) ? group.items.map((item) => {
      const productId = String(item?.productId || item?.product_id || "");
      const quantity = Number(item?.quantity);
      itemCount += 1;
      if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        throw new AppError("Checkout contains an invalid product or quantity.", 400, "CHECKOUT_ITEM_INVALID");
      }
      return { productId, quantity };
    }) : [];
    if (!items.length) throw new AppError("Each store needs at least one item.", 400, "CHECKOUT_ITEMS_REQUIRED");
    return { storeId, fulfillmentType, items };
  });

  if (itemCount > MAX_ITEMS_PER_CHECKOUT) {
    throw new AppError("Checkout contains too many items.", 400, "CHECKOUT_ITEM_LIMIT_EXCEEDED");
  }
  return groups;
}

function normalizeIdempotencyKey(value) {
  const key = String(value || "").trim();
  if (!key || key.length > 120 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new AppError("A valid checkout idempotency key is required.", 400, "CHECKOUT_KEY_INVALID");
  }
  return key;
}

function distanceMetersBetween(latA, lonA, latB, lonB) {
  if (![latA, lonA, latB, lonB].every((value) => Number.isFinite(Number(value)))) return 0;
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(Number(latB) - Number(latA));
  const dLon = radians(Number(lonB) - Number(lonA));
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(Number(latA))) * Math.cos(radians(Number(latB))) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function loadStores(client, groups) {
  const { rows } = await client.query(
    `select id, business_name, address_line_1, locality_name, city, state, pincode,
            latitude, longitude, is_open, delivery_enabled, pickup_enabled,
            razorpay_route_account_id, payout_setup_status, kyc_status,
            onboarding_status, is_blocklisted
     from stores
     where id = any($1::uuid[]) and deleted_at is null`,
    [groups.map((group) => group.storeId)],
  );
  const stores = new Map(rows.map((store) => [String(store.id), store]));
  for (const group of groups) {
    const store = stores.get(group.storeId);
    if (!store) throw new AppError("A store in this checkout is unavailable.", 404, "STORE_NOT_FOUND");
    if (store.kyc_status !== "VERIFIED" || store.onboarding_status !== "approved" || store.is_blocklisted) {
      throw new AppError(`${store.business_name} is not verified for selling.`, 409, "SELLER_KYC_REQUIRED");
    }
    if (store.is_open === false) throw new AppError(`${store.business_name} is closed right now.`, 409, "STORE_CLOSED");
    if (group.fulfillmentType === "delivery" && store.delivery_enabled === false) {
      throw new AppError(`${store.business_name} does not offer delivery.`, 409, "STORE_DELIVERY_DISABLED");
    }
    if (group.fulfillmentType === "pickup" && store.pickup_enabled === false) {
      throw new AppError(`${store.business_name} does not offer pickup.`, 409, "STORE_PICKUP_DISABLED");
    }
  }
  return stores;
}

async function resolveCheckoutAddress(client, { userId, address, groups, stores }) {
  if (address?.id) {
    const result = await client.query(
      `select id, latitude, longitude from user_addresses
       where id = $1 and user_id = $2 and deleted_at is null limit 1`,
      [address.id, userId],
    );
    if (!result.rowCount) throw new AppError("The selected address is unavailable.", 404, "CHECKOUT_ADDRESS_NOT_FOUND");
    return result.rows[0];
  }

  const primaryStore = stores.get(groups[0].storeId);
  const rawLabel = String(address?.label || "").trim().slice(0, 500);
  const hasAddressCoordinates = Number.isFinite(Number(address?.lat)) &&
    Number.isFinite(Number(address?.lng)) &&
    Math.abs(Number(address.lat)) <= 90 && Math.abs(Number(address.lng)) <= 180;
  const hasDelivery = groups.some((group) => group.fulfillmentType === "delivery");
  if (hasDelivery && (!rawLabel || !hasAddressCoordinates)) {
    throw new AppError("Choose a valid delivery location before checkout.", 422, "CHECKOUT_ADDRESS_REQUIRED");
  }

  const label = hasDelivery ? rawLabel : `Store pickup — ${primaryStore.business_name}`;
  const lat = hasDelivery ? Number(address.lat) : (primaryStore.latitude == null ? null : Number(primaryStore.latitude));
  const lng = hasDelivery ? Number(address.lng) : (primaryStore.longitude == null ? null : Number(primaryStore.longitude));
  const existing = await client.query(
    `select id, latitude, longitude from user_addresses
     where user_id = $1 and deleted_at is null and label = $2
       and latitude is not distinct from $3::numeric
       and longitude is not distinct from $4::numeric
     order by created_at desc limit 1`,
    [userId, label, lat, lng],
  );
  if (existing.rowCount) return existing.rows[0];

  const commaParts = label.split(",").map((part) => part.trim()).filter(Boolean);
  const pincode = label.match(/\b\d{6}\b/)?.[0] || primaryStore.pincode || "000000";
  const inserted = await client.query(
    `insert into user_addresses (
       user_id, label, address_line_1, locality, city, state, pincode, latitude, longitude, is_default
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,false)
     returning id, latitude, longitude`,
    [
      userId,
      hasDelivery ? "Delivery location" : "Store pickup",
      label || primaryStore.address_line_1 || "Pinned location",
      commaParts[1] || primaryStore.locality_name || primaryStore.city || "Locality",
      primaryStore.city || "City",
      primaryStore.state || "State",
      pincode,
      lat,
      lng,
    ],
  );
  return inserted.rows[0];
}

async function prepareCheckout(client, { actor, groups, address, paymentMethod }) {
  const stores = await loadStores(client, groups);
  const checkoutAddress = await resolveCheckoutAddress(client, {
    userId: actor.profile.id,
    address,
    groups,
    stores,
  });
  const previews = [];
  for (const [index, group] of groups.entries()) {
    const store = stores.get(group.storeId);
    const distanceMeters = group.fulfillmentType === "pickup"
      ? 0
      : distanceMetersBetween(checkoutAddress.latitude, checkoutAddress.longitude, store.latitude, store.longitude);
    const input = {
      storeId: group.storeId,
      addressId: checkoutAddress.id,
      paymentMethod,
      fulfillmentType: group.fulfillmentType,
      distanceMeters,
      items: group.items,
    };
    const preview = await previewOrder(client, { actor, input, waiveConvenienceFee: index > 0 });
    previews.push({ group, input, preview, store });
  }
  const totalPaise = Math.round(previews.reduce((sum, entry) => sum + Number(entry.preview.grandTotal || 0), 0) * 100);
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 100) {
    throw new AppError("The checkout total is invalid.", 422, "CHECKOUT_AMOUNT_INVALID");
  }
  return { address: checkoutAddress, previews, stores, totalPaise };
}

async function getSessionOrders(client, orderIds) {
  if (!Array.isArray(orderIds) || !orderIds.length) return [];
  const result = await client.query(
    `select o.*, s.business_name as store_name
     from orders o join stores s on s.id = o.store_id
     where o.id = any($1::uuid[]) and o.deleted_at is null
     order by array_position($1::uuid[], o.id)`,
    [orderIds],
  );
  return result.rows;
}

async function findOrCreateWalletSession(client, { actor, idempotencyKey, groups, address }) {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${actor.profile.id}:${idempotencyKey}`]);
  const existing = await client.query(
    `select * from multi_store_checkout_sessions
     where user_id = $1 and idempotency_key = $2 for update`,
    [actor.profile.id, idempotencyKey],
  );
  if (existing.rowCount) {
    const session = existing.rows[0];
    if (session.payment_method !== "wallet") throw new AppError("Checkout key was already used.", 409, "CHECKOUT_KEY_REUSED");
    if (session.status === "paid") return { session, orders: await getSessionOrders(client, session.order_ids), duplicate: true };
    throw new AppError("This checkout is already being processed.", 409, "CHECKOUT_IN_PROGRESS");
  }

  const prepared = await prepareCheckout(client, { actor, groups, address, paymentMethod: "wallet" });
  const sessionId = randomUUID();
  const inserted = await client.query(
    `insert into multi_store_checkout_sessions (
       id, user_id, address_id, idempotency_key, payment_method, amount_paise,
       store_ids, groups_json, status
     ) values ($1,$2,$3,$4,'wallet',$5,$6,$7::jsonb,'pending')
     returning *`,
    [
      sessionId,
      actor.profile.id,
      prepared.address.id,
      idempotencyKey,
      prepared.totalPaise,
      groups.map((group) => group.storeId),
      JSON.stringify(groups),
    ],
  );
  return { session: inserted.rows[0], prepared, duplicate: false };
}

export async function createMultiStoreWalletOrders({ actor, body, idempotencyKey: rawKey }) {
  const groups = normalizeCheckoutGroups(body.groups);
  const idempotencyKey = normalizeIdempotencyKey(rawKey);
  return withTransaction(async (client) => {
    const sessionResult = await findOrCreateWalletSession(client, {
      actor,
      idempotencyKey,
      groups,
      address: body.address,
    });
    if (sessionResult.duplicate) return { orders: sessionResult.orders, duplicate: true };

    const prepared = sessionResult.prepared;
    const orders = [];
    for (const [index, { input, preview }] of prepared.previews.entries()) {
      orders.push(await placeOrder(client, {
        actor,
        input: { ...input, walletAmount: Number(preview.grandTotal) },
        waiveConvenienceFee: index > 0,
      }));
    }
    const orderIds = orders.map((order) => order.id);
    await client.query(
      `update multi_store_checkout_sessions
       set status = 'paid', order_ids = $2::uuid[], updated_at = now()
       where id = $1`,
      [sessionResult.session.id, orderIds],
    );
    return { orders, duplicate: false };
  });
}

async function reserveGatewaySession({ actor, groups, address, idempotencyKey }) {
  return withTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${actor.profile.id}:${idempotencyKey}`]);
    const existing = await client.query(
      `select * from multi_store_checkout_sessions
       where user_id = $1 and idempotency_key = $2 for update`,
      [actor.profile.id, idempotencyKey],
    );
    if (existing.rowCount) {
      const session = existing.rows[0];
      if (session.payment_method !== "gateway") throw new AppError("Checkout key was already used.", 409, "CHECKOUT_KEY_REUSED");
      if (session.status !== "pending") throw new AppError("This checkout has already been completed.", 409, "CHECKOUT_ALREADY_COMPLETED");
      const prepared = session.gateway_order_id
        ? null
        : await prepareCheckout(client, { actor, groups, address, paymentMethod: "gateway" });
      return { session, existing: true, prepared };
    }

    const prepared = await prepareCheckout(client, { actor, groups, address, paymentMethod: "gateway" });
    const sessionId = randomUUID();
    const inserted = await client.query(
      `insert into multi_store_checkout_sessions (
         id, user_id, address_id, idempotency_key, payment_method, amount_paise,
         store_ids, groups_json, status
       ) values ($1,$2,$3,$4,'gateway',$5,$6,$7::jsonb,'pending')
       returning *`,
      [
        sessionId,
        actor.profile.id,
        prepared.address.id,
        idempotencyKey,
        prepared.totalPaise,
        groups.map((group) => group.storeId),
        JSON.stringify(groups),
      ],
    );
    return { session: inserted.rows[0], existing: false, prepared };
  });
}

export async function createMultiStoreRazorpayOrder({ actor, body, idempotencyKey: rawKey }) {
  const groups = normalizeCheckoutGroups(body.groups);
  const idempotencyKey = normalizeIdempotencyKey(rawKey || randomUUID());
  const reserved = await reserveGatewaySession({ actor, groups, address: body.address, idempotencyKey });
  if (reserved.session.gateway_order_id) {
    const existingOrder = await getRazorpayInstance().orders.fetch(reserved.session.gateway_order_id);
    return { ...existingOrder, orderId: existingOrder.id, amountPaise: existingOrder.amount, keyId: process.env.RAZORPAY_KEY_ID };
  }

  const transfers = reserved.prepared.previews
    .filter(({ store, preview }) =>
      process.env.RAZORPAY_ROUTE_TRANSFERS_ENABLED === "true" &&
      store.payout_setup_status === "active" &&
      store.razorpay_route_account_id &&
      Number(preview.storePayoutAmount) > 0,
    )
    .map(({ group, store, preview }) => ({
      account: store.razorpay_route_account_id,
      amount: Math.round(Number(preview.storePayoutAmount) * 100),
      currency: "INR",
      notes: { userId: actor.profile.id, storeId: group.storeId, checkoutSessionId: reserved.session.id },
      linked_account_notes: ["userId", "storeId", "checkoutSessionId"],
      on_hold: true,
    }));
  const order = await createRazorpayOrder({
    amount: reserved.session.amount_paise,
    currency: "INR",
    receipt: `msc_${reserved.session.id.replaceAll("-", "").slice(0, 16)}`,
    partial_payment: false,
    ...(transfers.length ? { transfers } : {}),
    notes: {
      userId: actor.profile.id,
      purpose: "store_order",
      checkoutSessionId: reserved.session.id,
      storeIds: reserved.session.store_ids.join(","),
    },
  });
  const stored = await query(
    `update multi_store_checkout_sessions
     set gateway_order_id = $2, updated_at = now()
     where id = $1 and status = 'pending' and gateway_order_id is null
     returning gateway_order_id`,
    [reserved.session.id, order.id],
  );
  const gatewayOrderId = stored.rows[0]?.gateway_order_id || (
    await query("select gateway_order_id from multi_store_checkout_sessions where id=$1", [reserved.session.id])
  ).rows[0]?.gateway_order_id;
  assertCondition(gatewayOrderId, "Could not reserve the Razorpay order for checkout.", 502, "CHECKOUT_ORDER_RESERVATION_FAILED");
  if (gatewayOrderId !== order.id) {
    const persistedOrder = await getRazorpayInstance().orders.fetch(gatewayOrderId);
    return { ...persistedOrder, orderId: persistedOrder.id, amountPaise: persistedOrder.amount, keyId: process.env.RAZORPAY_KEY_ID, checkoutSessionId: reserved.session.id };
  }
  return {
    ...order,
    orderId: order.id,
    amountPaise: order.amount,
    keyId: process.env.RAZORPAY_KEY_ID,
    checkoutSessionId: reserved.session.id,
  };
}

async function loadGatewaySession(client, { actor, razorpayOrderId }) {
  const result = await client.query(
    `select * from multi_store_checkout_sessions
     where gateway_order_id = $1 and user_id = $2
     limit 1 for update`,
    [razorpayOrderId, actor.profile.id],
  );
  if (!result.rowCount) throw new AppError("Checkout session not found.", 404, "CHECKOUT_SESSION_NOT_FOUND");
  return result.rows[0];
}

async function mapTransfersToStores(client, razorpayOrder, storeIds) {
  const transfers = Array.isArray(razorpayOrder.transfers) ? razorpayOrder.transfers : [];
  if (!transfers.length) return {};
  const storesResult = await client.query(
    `select id, razorpay_route_account_id from stores where id = any($1::uuid[])`,
    [storeIds],
  );
  const accountToStoreId = new Map(storesResult.rows
    .filter((store) => store.razorpay_route_account_id)
    .map((store) => [String(store.razorpay_route_account_id), String(store.id)]));
  const byStoreId = {};
  for (const transfer of transfers) {
    const storeId = String(transfer.notes?.storeId || accountToStoreId.get(String(transfer.linked_account || transfer.account || "")) || "");
    if (!storeIds.includes(storeId) || byStoreId[storeId]) {
      throw new AppError("Razorpay transfer could not be safely mapped to a store.", 409, "PAYMENT_TRANSFER_UNMAPPED");
    }
    byStoreId[storeId] = transfer;
  }
  return byStoreId;
}

export async function verifyMultiStoreRazorpayPayment({ actor, body }) {
  const razorpayOrderId = String(body.razorpay_order_id || "");
  const razorpayPaymentId = String(body.razorpay_payment_id || "");
  const razorpaySignature = String(body.razorpay_signature || "");
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw new AppError("Missing payment fields.", 400, "PAYMENT_FIELDS_REQUIRED");
  }

  const prior = await query(
    `select id, status, gateway_payment_id, order_ids
     from multi_store_checkout_sessions
     where gateway_order_id = $1 and user_id = $2 limit 1`,
    [razorpayOrderId, actor.profile.id],
  );
  if (!prior.rowCount) throw new AppError("Checkout session not found.", 404, "CHECKOUT_SESSION_NOT_FOUND");
  if (prior.rows[0].status === "paid") {
    assertCondition(prior.rows[0].gateway_payment_id === razorpayPaymentId, "Payment does not match this checkout.", 409, "CHECKOUT_PAYMENT_MISMATCH");
    const { rows } = await query(
      `select o.*, s.business_name as store_name from orders o
       join stores s on s.id = o.store_id where o.id = any($1::uuid[])
       order by array_position($1::uuid[], o.id)`,
      [prior.rows[0].order_ids],
    );
    return { orders: rows, order: rows[0] || null, duplicate: true };
  }
  if (prior.rows[0].status === "refunded") {
    throw new AppError("This payment was already refunded.", 409, "CHECKOUT_ALREADY_REFUNDED");
  }

  verifyRazorpaySignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });
  const razorpayOrder = await fetchPaidRazorpayOrder(razorpayOrderId);
  let session;
  try {
    const result = await withTransaction(async (client) => {
      session = await loadGatewaySession(client, { actor, razorpayOrderId });
      if (session.status === "paid") {
        assertCondition(session.gateway_payment_id === razorpayPaymentId, "Payment does not match this checkout.", 409, "CHECKOUT_PAYMENT_MISMATCH");
        return getSessionOrders(client, session.order_ids).then((orders) => ({ orders, duplicate: true }));
      }
      if (session.status !== "pending") throw new AppError("Checkout is not payable.", 409, "CHECKOUT_NOT_PAYABLE");
      assertRazorpayOrderContext(razorpayOrder, { userId: actor.profile.id, purpose: "store_order", amountPaise: session.amount_paise });
      assertCondition(razorpayOrder.notes?.checkoutSessionId === session.id, "Payment does not match this checkout session.", 409, "CHECKOUT_SESSION_MISMATCH");
      assertCondition(razorpayOrder.amount === session.amount_paise, "Payment amount does not match the checkout total.", 409, "CHECKOUT_AMOUNT_MISMATCH");
      const groups = normalizeCheckoutGroups(session.groups_json);
      assertCondition(
        String(razorpayOrder.notes?.storeIds || "").split(",").filter(Boolean).sort().join(",") === session.store_ids.map(String).sort().join(","),
        "Payment store list does not match this checkout.",
        409,
        "PAYMENT_STORE_MISMATCH",
      );
      const prepared = await prepareCheckout(client, {
        actor,
        groups,
        address: { id: session.address_id },
        paymentMethod: "gateway",
      });
      assertCondition(prepared.totalPaise === Number(session.amount_paise), "Store prices changed after payment was started.", 409, "CHECKOUT_TOTAL_CHANGED");
      const transfersByStoreId = await mapTransfersToStores(client, razorpayOrder, session.store_ids.map(String));
      const orders = [];
      for (const [index, { input }] of prepared.previews.entries()) {
        orders.push(await placeOrder(client, {
          actor,
          input: {
            ...input,
            gatewayOrderId: razorpayOrderId,
            gatewayPaymentId: razorpayPaymentId,
            gatewaySignature: razorpaySignature,
          },
          verifiedGatewayPayment: {
            order: razorpayOrder,
            checkoutSessionId: session.id,
            transfersByStoreId,
            recordGatewayTxn: index === 0,
          },
          waiveConvenienceFee: index > 0,
        }));
      }
      const orderIds = orders.map((order) => order.id);
      await client.query(
        `update multi_store_checkout_sessions
         set status='paid', gateway_payment_id=$2, order_ids=$3::uuid[], updated_at=now()
         where id=$1`,
        [session.id, razorpayPaymentId, orderIds],
      );
      return { orders, duplicate: false };
    });
    return { ...result, order: result.orders[0] || null };
  } catch (error) {
    const latest = await query(
      `select status, gateway_payment_id, refund_id, order_ids from multi_store_checkout_sessions where id=$1`,
      [session?.id || prior.rows[0].id],
    ).catch(() => ({ rows: [] }));
    if (latest.rows[0]?.status === "paid") {
      const { rows } = await query(
        `select o.*, s.business_name as store_name from orders o
         join stores s on s.id=o.store_id where o.id=any($1::uuid[])
         order by array_position($1::uuid[],o.id)`,
        [latest.rows[0].order_ids],
      );
      if (rows.length) return { orders: rows, order: rows[0], duplicate: true };
    }
    if (latest.rows[0]?.status === "pending" && !latest.rows[0]?.refund_id) {
      try {
        const refund = await createRazorpayRefund(razorpayPaymentId, {
          amount: Number(razorpayOrder.amount),
          reverse_all: true,
          receipt: `checkout_${String(session?.id || prior.rows[0].id).replaceAll("-", "").slice(0, 20)}`,
          notes: { checkoutSessionId: session?.id || prior.rows[0].id, reason: "Order creation failed after payment capture" },
        }, {
          idempotencyKey: `blipout_checkout_${createHash("sha256")
            .update(String(session?.id || prior.rows[0].id))
            .digest("hex")
            .slice(0, 32)}`,
        });
        await withTransaction(async (client) => {
          await client.query(
            `update multi_store_checkout_sessions
             set status='refunded', gateway_payment_id=$2, refund_id=$3, updated_at=now()
             where id=$1 and status='pending'`,
            [session?.id || prior.rows[0].id, razorpayPaymentId, refund.id],
          );
          await createPaymentRecord(client, {
            userId: actor.profile.id,
            paymentPurpose: PAYMENT_PURPOSE.ORDER_REFUND,
            gatewayProvider: "razorpay",
            gatewayTxnId: refund.id,
            amount: Number(razorpayOrder.amount) / 100,
            taxAmount: 0,
            totalAmount: Number(razorpayOrder.amount) / 100,
            status: PAYMENT_STATUS.REFUNDED,
            paidAt: new Date(),
            referenceType: "multi_store_checkout",
            referenceId: session?.id || prior.rows[0].id,
            metadataJson: { source: "razorpay_checkout_refund", originalPaymentId: razorpayPaymentId },
          });
        });
        throw new AppError("Payment was captured, but checkout failed. A full refund was initiated.", 409, "CHECKOUT_REFUNDED");
      } catch (refundError) {
        if (refundError instanceof AppError && refundError.code === "CHECKOUT_REFUNDED") throw refundError;
        await recordCriticalError({
          source: "multi-store-checkout",
          code: "CHECKOUT_REFUND_FAILED",
          message: `Payment ${razorpayPaymentId} was captured but checkout and refund failed. Session ${session?.id || prior.rows[0].id}. ${refundError?.message || "Unknown refund failure"}`,
          stack: refundError?.stack,
        }).catch(() => {});
        throw new AppError("Payment was captured but the order could not be created. Support has been alerted.", 502, "CHECKOUT_REFUND_FAILED");
      }
    }
    throw error;
  }
}
