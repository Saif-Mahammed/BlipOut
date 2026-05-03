import { Router } from "express";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { requireRole } from "../middleware/require-role.js";
import { ROLES } from "../config/constants.js";
import { asyncHandler } from "../utils/async-handler.js";
import { assertNotBlocklisted } from "../services/blocklist-service.js";

const router = Router();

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
    const isAvailable = req.body?.isAvailable !== false;
    const { rows } = await query(
      `
        update delivery_partners
        set is_available=$2,
            updated_at=now()
        where user_id=$1
        returning id, is_available
      `,
      [req.auth.profile.id, isAvailable],
    );
    if (!rows.length) return res.status(404).json({ success: false, error: "Delivery partner not found" });
    await assertNotBlocklisted("DELIVERY_PARTNER", rows[0].id);
    res.json({ success: true, data: rows[0] });
  }),
);

export default router;
