import { Router } from "express";
import { env } from "../config/env.js";
import { ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";
import { assertLocationAllowed } from "../services/location-service.js";
import { notifyNearbyThela } from "../services/notification-service.js";
import {
  assertRazorpayOrderContext,
  calculateInclusiveGstPaise,
  fetchPaidRazorpayOrder,
  verifyRazorpaySignature,
} from "../services/razorpay-service.js";
import {
  getThelaPayoutSetup,
  updateThelaPayoutSetup,
} from "../services/vendor-payout-service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import { payoutSetupSchema } from "../validators/store.js";

const router = Router();
router.use(requireAuth);
router.use(requireRole(ROLES.THELA_VENDOR));

router.get("/broadcast/status", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `
      select
        is_broadcasting,
        broadcast_lat,
        broadcast_lon,
        broadcast_started_at,
        broadcast_at
      from profiles
      where id=$1
      limit 1
    `,
    [req.auth.profile.id],
  );
  const profile = rows[0] || {};
  const isFresh = profile.broadcast_started_at
    ? new Date(profile.broadcast_started_at).getTime() > Date.now() - 4 * 60 * 60 * 1000
    : false;
  res.json({
    success: true,
    data: {
      isBroadcasting: Boolean(profile.is_broadcasting && isFresh),
      broadcastLat: profile.broadcast_lat == null ? null : Number(profile.broadcast_lat),
      broadcastLon: profile.broadcast_lon == null ? null : Number(profile.broadcast_lon),
      broadcastStartedAt: profile.broadcast_started_at || null,
      lastBroadcastAt: profile.broadcast_at || null,
    },
  });
}));

router.post("/broadcast/start", asyncHandler(async (req, res) => {
  const { lat, lon } = req.body;
  if (!lat || !lon) return res.status(400).json({ success: false, error: "lat and lon required" });
  const current = await query(
    "select broadcast_at from profiles where id=$1",
    [req.auth.profile.id],
  );
  const lastBroadcastAt = current.rows[0]?.broadcast_at
    ? new Date(current.rows[0].broadcast_at).getTime()
    : 0;
  if (lastBroadcastAt && Date.now() - lastBroadcastAt < 2 * 60 * 60 * 1000) {
    return res.status(429).json({
      success: false,
      error: "You can broadcast once every 2 hours.",
    });
  }
  await assertNotBlocklisted("VENDOR", req.auth.profile.id);
  await assertLocationAllowed({
    entityType: "VENDOR",
    entityId: req.auth.profile.id,
    lat,
    lng: lon,
  });
  const updated = await query(
    "update profiles set is_broadcasting=true, broadcast_lat=$1, broadcast_lon=$2, broadcast_started_at=now(), broadcast_at=now(), last_latitude=$1, last_longitude=$2, last_location_at=now() where id=$3 returning broadcast_started_at",
    [lat, lon, req.auth.profile.id],
  );
  const { rows } = await query(
    `
      select distinct p.id as customer_id,
        (
          6371000 * 2 * asin(
            sqrt(
              power(sin(radians((p.last_latitude::numeric - $1::numeric) / 2)), 2) +
              cos(radians($1::numeric)) *
              cos(radians(p.last_latitude::numeric)) *
              power(sin(radians((p.last_longitude::numeric - $2::numeric) / 2)), 2)
            )
          )
        ) as distance_meters
      from profiles p
      join push_subscriptions ps on ps.user_id=p.id and ps.is_active=true
      where p.default_role='customer'
        and p.last_latitude is not null
        and p.last_longitude is not null
        and (
          6371000 * 2 * asin(
            sqrt(
              power(sin(radians((p.last_latitude::numeric - $1::numeric) / 2)), 2) +
              cos(radians($1::numeric)) *
              cos(radians(p.last_latitude::numeric)) *
              power(sin(radians((p.last_longitude::numeric - $2::numeric) / 2)), 2)
            )
          )
        ) <= 3000
      order by distance_meters asc
      limit 500
    `,
    [lat, lon],
  );
  await notifyNearbyThela({
    thelaUserId: req.auth.profile.id,
    thelaName: req.auth.profile.full_name || "Your Small Vendor profile",
    customerIds: rows.map((row) => row.customer_id),
  });
  return res.json({
    success: true,
    data: {
      notified: rows.length,
      isBroadcasting: true,
      broadcastLat: Number(lat),
      broadcastLon: Number(lon),
      broadcastStartedAt: updated.rows?.[0]?.broadcast_started_at || new Date().toISOString(),
    },
  });
}));

router.post("/broadcast/stop", asyncHandler(async (req, res) => {
  await query("update profiles set is_broadcasting=false, broadcast_lat=null, broadcast_lon=null where id=$1", [req.auth.profile.id]);
  res.json({ success: true });
}));

router.get("/followers", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select p.id, p.full_name from thela_followers tf join profiles p on p.id=tf.follower_user_id where tf.thela_user_id=$1",
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.get("/stop-requests", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select sr.*, p.full_name as customer_name from thela_stop_requests sr join profiles p on p.id=sr.customer_user_id where sr.thela_user_id=$1 and sr.status='pending' order by sr.created_at desc",
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.get("/payout-setup", asyncHandler(async (req, res) => {
  const data = await withTransaction((client) =>
    getThelaPayoutSetup(client, { actor: req.auth })
  );
  res.json({ success: true, data });
}));

router.patch(
  "/payout-setup",
  validate({ body: payoutSetupSchema }),
  asyncHandler(async (req, res) => {
    const data = await withTransaction((client) =>
      updateThelaPayoutSetup(client, {
        actor: req.auth,
        input: req.body,
      })
    );
    res.json({ success: true, data });
  }),
);

router.patch("/stop-requests/:id", asyncHandler(async (req, res) => {
  const { status } = req.body;
  await query("update thela_stop_requests set status=$1 where id=$2 and thela_user_id=$3", [status, req.params.id, req.auth.profile.id]);
  res.json({ success: true });
}));

router.post("/subscription/renew", asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body;

  verifyRazorpaySignature({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
  });
  const razorpayOrder = await fetchPaidRazorpayOrder(razorpay_order_id);
  assertRazorpayOrderContext(razorpayOrder, {
    userId: req.auth.profile.id,
    purpose: "thela_onboarding",
    amountPaise: env.thelaSubscriptionAmountPaise,
  });

  const data = await withTransaction(async (client) => {
    const newEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const inserted = await client.query(
      `
        insert into thela_subscriptions (
          user_id,
          razorpay_payment_id,
          amount_paise,
          gst_paise,
          status,
          period_start,
          period_end
        )
        values ($1,$2,$3,$4,'active',now(),$5)
        on conflict (razorpay_payment_id) do nothing
        returning period_end
      `,
      [
        req.auth.profile.id,
        razorpay_payment_id,
        env.thelaSubscriptionAmountPaise,
        calculateInclusiveGstPaise(env.thelaSubscriptionAmountPaise),
        newEnd,
      ],
    );

    if (!inserted.rowCount) {
      const existing = await client.query(
        "select period_end from thela_subscriptions where razorpay_payment_id=$1 and user_id=$2",
        [razorpay_payment_id, req.auth.profile.id],
      );
      return { expiresAt: existing.rows[0]?.period_end || null, duplicate: true };
    }

    await client.query(
      "update profiles set subscription_status='active', subscription_expires_at=$1 where id=$2",
      [newEnd, req.auth.profile.id],
    );

    return { expiresAt: inserted.rows[0].period_end, duplicate: false };
  });
  return res.json({ success: true, data });
}));

export default router;
