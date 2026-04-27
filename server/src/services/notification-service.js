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
  if (!env.vapidPublicKey) return;
  const webPush = await getWebPush();
  const { rows } = await query(
    "select endpoint, subscription_json from push_subscriptions where user_id=$1 and is_active=true",
    [userId],
  );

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

export async function notifyOrderPlaced({ order, storeOwnerId }) {
  await sendPushToUser(storeOwnerId, {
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
    await sendPushToUser(customerId, {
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
      body: "Tap to stop them before they pass.",
      data: { event: "thela_nearby", thelaUserId },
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
