import { Router } from "express";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { requireRole } from "../middleware/require-role.js";
import { FEATURE_FLAGS, ROLES } from "../config/constants.js";
import { asyncHandler } from "../utils/async-handler.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";
import { AppError } from "../utils/app-error.js";
import { postSafetyCheckinConfirmation } from "../controllers/local-feature-controller.js";
import { assertActiveDeliveryPartner, setDeliveryPartnerAvailability } from "../services/delivery-partner-service.js";
import { withTransaction } from "../db/transaction.js";
import { sendNotification } from "../services/notification-service.js";

const router = Router();

router.use(requireRole(ROLES.LOCAL_MOBILITY_PROVIDER), asyncHandler(async (req, res, next) => {
  req.deliveryPartner = await assertActiveDeliveryPartner({ query }, req.auth.profile.id);
  next();
}));

router.get("/me", (req, res) => {
  const { id, store_id, status, is_available } = req.deliveryPartner;
  res.json({ success: true, data: { id, store_id, status, is_available } });
});

router.post(
  "/location-ping",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  asyncHandler(async (req, res) => {
    const lat = Number(req.body?.lat ?? req.body?.latitude);
    const lng = Number(req.body?.lng ?? req.body?.lon ?? req.body?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ success: false, error: "lat and lng required" });
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ success: false, error: "Valid lat and lng required" });
    }
    const partnerResult = await query(
      "select id from delivery_partners where user_id=$1",
      [req.auth.profile.id],
    );
    if (!partnerResult.rows.length) return res.status(404).json({ success: false, error: "Delivery partner not found" });
    await assertNotBlocklisted("DELIVERY_PARTNER", partnerResult.rows[0].id);
    const { rows } = await query(
      `
        update delivery_partners
        set last_latitude=$2,
            last_longitude=$3,
            last_location_at=now(),
            updated_at=now()
        where user_id=$1
        returning id
      `,
      [req.auth.profile.id, lat, lng],
    );
    const redis = await ensureRedisConnection();
    if (redis) {
      await redis.set(
        `partner_location:${rows[0].id}`,
        JSON.stringify({ lat, lng, at: new Date().toISOString() }),
        "EX",
        60,
      );
    }
    res.json({ success: true });
  }),
);

router.post(
  "/availability",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  asyncHandler(async (req, res) => {
    if (typeof req.body?.isAvailable !== "boolean") throw new AppError("Choose online or offline.", 400, "AVAILABILITY_REQUIRED");
    const { partner, assignments } = await withTransaction((client) => setDeliveryPartnerAvailability(client, {
      userId: req.auth.profile.id, isAvailable: req.body.isAvailable,
    }));
    const notifications = await Promise.allSettled(assignments.map((assignment) => sendNotification("DELIVERY_PARTNER", assignment.userId, {
      title: "New delivery assigned", body: `Order #${assignment.orderNumber} is ready for pickup.`, type: "delivery_assigned",
      data: { event: "delivery_assigned", orderId: assignment.orderId, storeId: assignment.storeId },
    })));
    notifications.forEach((result) => { if (result.status === "rejected") console.warn("Delivery assignment notification failed", result.reason?.code || "NOTIFICATION_FAILED"); });
    res.json({ success: true, data: { ...partner, assigned_orders: assignments.length } });
  }),
);

router.post(
  "/safety-checkins/:checkinId/confirm",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  asyncHandler(postSafetyCheckinConfirmation),
);

router.get(
  "/earnings",
  requireRole(ROLES.LOCAL_MOBILITY_PROVIDER),
  asyncHandler(async (req, res) => {
    const featureResult = await query(
      "select is_enabled from feature_flags where key=$1",
      [FEATURE_FLAGS.PARTNER_EARNINGS_ENABLED],
    );
    if (!featureResult.rows[0]?.is_enabled) {
      throw new AppError("This feature is not enabled yet.", 404, "PARTNER_EARNINGS_DISABLED");
    }
    const { rows } = await query(
      `
        select
          dp.id as partner_id,
          coalesce(sum(o.delivery_partner_payout_amount), 0) as total_earnings,
          count(*) filter (where o.status = 'delivered')::int as completed_orders,
          coalesce(avg(r.rating), 0) as average_rating
        from delivery_partners dp
        left join orders o on o.delivery_partner_id = dp.id and o.deleted_at is null
        left join reviews r on r.delivery_partner_id = dp.id and r.deleted_at is null
        where dp.user_id = $1
        group by dp.id
        limit 1
      `,
      [req.auth.profile.id],
    );
    res.json({ success: true, data: rows[0] || null });
  }),
);

export default router;
