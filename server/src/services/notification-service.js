import { query } from "../db/pool.js";
import { env } from "../config/env.js";

async function getWebPush() {
  const webPush = await import("web-push");
  if (env.vapidPublicKey && env.vapidPrivateKey) {
    webPush.default.setVapidDetails(
      env.vapidEmail,
      env.vapidPublicKey,
      env.vapidPrivateKey,
    );
  }
  return webPush.default;
}

export async function sendPushToUser(userId, payload) {
  const webPush = env.vapidPublicKey ? await getWebPush() : null;
  const { rows } = await query(
    "select endpoint, subscription_json from push_subscriptions where user_id=$1 and is_active=true",
    [userId],
  );

  const isCall = payload.data?.call === true
    || payload.data?.event === "direct_call"
    || payload.data?.event === "store_call"
    || payload.data?.event === "thela_call"
    || payload.type === "direct_call"
    || payload.type === "store_call"
    || payload.type === "thela_call";
  const pushOptions = isCall
    ? { timeout: 6000, TTL: 60, urgency: "high" }
    : { timeout: 4000, TTL: 86400, urgency: "normal" };

  if (webPush && rows.length > 0) {
    await Promise.allSettled(
      rows.map(async (row) => {
        try {
          await webPush.sendNotification(row.subscription_json, JSON.stringify(payload), pushOptions);
        } catch (error) {
          if (error.statusCode === 410 || error.statusCode === 404) {
            await query("update push_subscriptions set is_active=false where endpoint=$1", [
              row.endpoint,
            ]).catch(() => null);
          }
        }
      }),
    );
  }

  await query(
    "insert into notification_log (user_id, event_type, title, body, data_json) values ($1,$2,$3,$4,$5)",
    [
      userId,
      payload.data?.event || "generic",
      payload.title,
      payload.body || null,
      payload.data || {},
    ],
  );
}

export async function sendNotification(entityType, entityId, payload) {
  const type = payload.type || payload.data?.event || "general";
  const userId = entityType === "USER" || entityType === "VENDOR" ? entityId : null;
  const storeId = payload.storeId || payload.data?.storeId || null;
  const { rows } = await query(
    `
      insert into notifications (entity_type, entity_id, user_id, store_id, title, body, type, data_json, metadata)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      returning *
    `,
    [
      entityType,
      entityId,
      userId,
      storeId,
      payload.title,
      payload.body || null,
      type,
      payload.data || {},
      payload.data || {},
    ],
  );

  let pushSent = false;
  if (entityId && entityType !== "ADMIN") {
    const userId = entityType === "VENDOR" || entityType === "USER" || entityType === "DELIVERY_PARTNER"
      ? entityId
      : null;
    if (userId) {
      await sendPushToUser(userId, payload).catch(() => null);
      pushSent = true;
    }
  }

  if (pushSent) {
    await query(
      "update notifications set push_sent=true, push_sent_at=now() where id=$1",
      [rows[0].id],
    );
  }

  return { ...rows[0], push_sent: pushSent };
}

export async function sendPushToEntity(entityType, entityId, title, body, data = {}) {
  return sendNotification(entityType, entityId, {
    title,
    body,
    data,
    type: data.event || "general",
  });
}

export async function listNotifications(entityType, entityId) {
  const { rows } = await query(
    `
      select *
      from notifications
      where (entity_type = $1 and entity_id = $2)
         or user_id = $2
      order by created_at desc
      limit 50
    `,
    [entityType, entityId],
  );
  return rows;
}

export async function markAllNotificationsRead(entityType, entityId) {
  await query(
    "update notifications set is_read=true where (entity_type=$1 and entity_id=$2) or user_id=$2",
    [entityType, entityId],
  );
}

export async function markNotificationRead(userId, notificationId) {
  const { rows } = await query(
    `update notifications set is_read=true
     where id=$1 and (user_id=$2 or (entity_type in ('USER','VENDOR') and entity_id=$2))
     returning id`,
    [notificationId, userId],
  );
  return Boolean(rows[0]);
}

export async function notifyLifecycle({ entityType = "USER", userId, storeId, event, title, body, metadata = {} }) {
  if (!userId) return null;
  return sendNotification(entityType, userId, {
    type: event,
    title,
    body,
    storeId,
    data: { event, ...metadata, ...(storeId ? { storeId } : {}) },
  });
}

export async function notifyOrderPlaced({ order, storeOwnerId }) {
  await sendNotification("VENDOR", storeOwnerId, {
    title: "New Order",
    body: `Order #${order.order_number} - Rs ${order.grand_total}`,
    data: { event: "ORDER_PAID_HELD", orderId: order.id, storeId: order.store_id },
    actions: [{ action: "accept", title: "Accept" }],
  });
}

export async function notifyOrderStatus({ order, customerId, status }) {
  const isRefunded = order?.payment_status === "refunded";
  const isPickup = order?.fulfillment_type === "pickup";
  const map = {
    confirmed: {
      title: "Order accepted by store",
      body: `Order #${order.order_number} was accepted and will be prepared shortly.`,
    },
    preparing: {
      title: "Your store is preparing the order",
      body: `Order #${order.order_number} is being packed by the store.`,
    },
    ready_for_pickup: {
      title: isPickup ? "Ready to get it yourself" : "Order packed & ready",
      body: isPickup
        ? `Order #${order.order_number} is ready at the store. Share your 4-digit handover code when collecting.`
        : `Order #${order.order_number} is ready for delivery handoff.`,
    },
    store_handoff: {
      title: "Out for delivery soon",
      body: `The store handed off order #${order.order_number} for delivery. Share your 4-digit code only after receiving it.`,
    },
    out_for_delivery: {
      title: "Order is on the way",
      body: `Your delivery partner has picked up order #${order.order_number} and is heading to you.`,
    },
    cancelled: {
      title: isRefunded ? "Order cancelled · Refund initiated" : "Order Cancelled",
      body: isRefunded
        ? `Order #${order.order_number} was cancelled. Your refund has been initiated and any other accepted store orders continue as normal.`
        : `Order #${order.order_number} was cancelled.`,
    },
    delivered: {
      title: "Order delivered",
      body: `Order #${order.order_number} handoff is confirmed. Thanks for ordering with BlipOut!`,
    },
  };
  const msg = map[status];
  if (msg) {
    await sendNotification("USER", customerId, {
      ...msg,
      data: { event: orderLifecycleEvent(status), orderId: order.id, storeId: order.store_id },
    });
  }
}

export function orderLifecycleEvent(status) {
  return ({
    confirmed: "ORDER_ACCEPTED",
    delivered: "ORDER_DELIVERED",
    cancelled: "ORDER_CANCELLED_REFUNDED",
  })[status] || `order_${status}`;
}

export async function notifyNearbyThela({ thelaUserId, thelaName, customerIds }) {
  for (const customerId of customerIds) {
    await sendNotification("USER", customerId, {
      title: `${thelaName} is nearby!`,
      body: "They're close by. Tap to see their menu.",
      type: "thela_nearby",
      data: { event: "thela_nearby", type: "thela_nearby", thelaId: thelaUserId },
      actions: [
        { action: "stop", title: "Stop Him!" },
        { action: "dismiss", title: "No Thanks" },
      ],
    }).catch(() => null);
  }
}

export async function notifyThelaStop({ thelaUserId, customerName }) {
  await sendNotification("VENDOR", thelaUserId, {
    title: `${customerName} wants you to stop!`,
    body: "A nearby customer wants to buy from you.",
    type: "thela_stop_request",
    data: { event: "thela_stop_request" },
  }).catch(() => null);
}

export async function notifyWalletCredit({ userId, amount }) {
  await sendPushToUser(userId, {
    title: "Wallet Credited",
    body: `Rs ${amount} added to your BlipOut wallet.`,
    data: { event: "wallet_credit" },
  });
}
