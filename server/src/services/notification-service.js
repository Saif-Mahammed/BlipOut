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

  if (webPush) {
    for (const row of rows) {
      try {
        await webPush.sendNotification(row.subscription_json, JSON.stringify(payload));
      } catch (error) {
        if (error.statusCode === 410 || error.statusCode === 404) {
          await query("update push_subscriptions set is_active=false where endpoint=$1", [
            row.endpoint,
          ]);
        }
      }
    }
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
  const { rows } = await query(
    `
      insert into notifications (entity_type, entity_id, title, body, type, data_json)
      values ($1,$2,$3,$4,$5,$6)
      returning *
    `,
    [
      entityType,
      entityId,
      payload.title,
      payload.body || null,
      type,
      payload.data || {},
    ],
  );

  let pushSent = false;
  if (entityId && entityType !== "ADMIN") {
    const userId = entityType === "VENDOR" || entityType === "USER" || entityType === "DELIVERY_PARTNER"
      ? entityId
      : null;
    if (userId) {
      await sendPushToUser(userId, payload);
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
      where entity_type = $1
        and entity_id = $2
      order by created_at desc
      limit 50
    `,
    [entityType, entityId],
  );
  return rows;
}

export async function markAllNotificationsRead(entityType, entityId) {
  await query(
    "update notifications set is_read=true where entity_type=$1 and entity_id=$2",
    [entityType, entityId],
  );
}

export async function notifyOrderPlaced({ order, storeOwnerId }) {
  await sendNotification("VENDOR", storeOwnerId, {
    title: "New Order",
    body: `Order #${order.order_number} - Rs ${order.grand_total}`,
    data: { event: "order_placed", orderId: order.id },
    actions: [{ action: "accept", title: "Accept" }],
  });
}

export async function notifyOrderStatus({ order, customerId, status }) {
  const map = {
    confirmed: {
      title: "Order Confirmed",
      body: `Your order #${order.order_number} was confirmed by the store.`,
    },
    in_transit: { title: "On the Way", body: "Your order is out for delivery." },
    out_for_delivery: { title: "On the Way", body: "Your order is out for delivery." },
    delivered: {
      title: "Delivered",
      body: `Order #${order.order_number} delivered. Tap to rate.`,
      actions: [{ action: "rate", title: "Rate Experience" }],
    },
    cancelled: {
      title: "Order Cancelled",
      body: `Order #${order.order_number} was cancelled.`,
    },
  };
  const msg = map[status];
  if (msg) {
    await sendNotification("USER", customerId, {
      ...msg,
      data: { event: `order_${status}`, orderId: order.id },
    });
  }
}

export async function notifyRiderAvailable({ riderId, order }) {
  await sendPushToUser(riderId, {
    title: "Delivery Available",
    body: `Pickup from ${order.store_name || "store"}`,
    data: { event: "pickup_available", orderId: order.id },
    actions: [
      { action: "accept", title: "Accept" },
      { action: "decline", title: "Decline" },
    ],
  });
}

export async function notifyNearbyThela({ thelaUserId, thelaName, customerIds }) {
  for (const customerId of customerIds) {
    await sendPushToUser(customerId, {
      title: `${thelaName} is nearby!`,
      body: "They're close by. Tap to see their menu.",
      data: { event: "thela_nearby", type: "thela_nearby", thelaId: thelaUserId },
      actions: [
        { action: "stop", title: "Stop Him!" },
        { action: "dismiss", title: "No Thanks" },
      ],
    });
  }
}

export async function notifyThelaStop({ thelaUserId, customerName }) {
  await sendPushToUser(thelaUserId, {
    title: `${customerName} wants you to stop!`,
    body: "A nearby customer wants to buy from you.",
    data: { event: "thela_stop_request" },
  });
}

export async function notifyWalletCredit({ userId, amount }) {
  await sendPushToUser(userId, {
    title: "Wallet Credited",
    body: `Rs ${amount} added to your BlipOut wallet.`,
    data: { event: "wallet_credit" },
  });
}
