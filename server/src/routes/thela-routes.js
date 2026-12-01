import { Router } from "express";
import { query } from "../db/pool.js";
import { requireRole } from "../middleware/require-role.js";
import { notifyNearbyThela, notifyThelaStop } from "../services/notification-service.js";
import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();
const validCoordinate = (value, min, max) => value !== null && value !== ""
  && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;

router.get("/status", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select (is_broadcasting and broadcast_at > now() - interval '3 minutes') as is_broadcasting,
            broadcast_lat, broadcast_lon, broadcast_at, broadcast_started_at
       from profiles where id=$1 and default_role=$2 and deleted_at is null`,
    [req.auth.profile.id, ROLES.THELA_VENDOR],
  );
  if (!rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
  const status = rows[0];
  res.json({ success: true, data: {
    isBroadcasting: status.is_broadcasting,
    lat: status.broadcast_lat == null ? null : Number(status.broadcast_lat),
    lng: status.broadcast_lon == null ? null : Number(status.broadcast_lon),
    locationUpdatedAt: status.broadcast_at,
    broadcastStartedAt: status.broadcast_started_at,
  } });
}));

router.patch("/broadcast", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const isBroadcasting = req.body?.isBroadcasting;
  if (typeof isBroadcasting !== "boolean") {
    throw new AppError("isBroadcasting must be true or false.", 400, "THELA_BROADCAST_STATE_REQUIRED");
  }

  if (!isBroadcasting) {
    const { rows } = await query(
      `update profiles set is_broadcasting=false, broadcast_started_at=null, updated_at=now()
       where id=$1 and default_role=$2 and deleted_at is null returning id`,
      [req.auth.profile.id, ROLES.THELA_VENDOR],
    );
    if (!rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
    return res.json({ success: true, data: { isBroadcasting: false } });
  }

  const { lat, lng } = req.body;
  if (!validCoordinate(lat, -90, 90) || !validCoordinate(lng, -180, 180)) {
    throw new AppError("A valid GPS location is required to start live sharing.", 400, "THELA_LOCATION_INVALID");
  }
  const { rows: current } = await query("select (is_broadcasting and broadcast_at > now() - interval '3 minutes') as is_broadcasting from profiles where id=$1 and default_role=$2 and deleted_at is null", [
    req.auth.profile.id,
    ROLES.THELA_VENDOR,
  ]);
  if (!current[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");

  const { rows } = await query(
    `update profiles
       set is_broadcasting=true,
           broadcast_lat=$3,
           broadcast_lon=$4,
           broadcast_at=now(),
           broadcast_started_at=case
             when is_broadcasting and broadcast_at > now() - interval '3 minutes' then coalesce(broadcast_started_at, now())
             else now()
           end,
           last_latitude=$3,
           last_longitude=$4,
           last_location_at=now(),
           updated_at=now()
     where id=$1 and default_role=$2 and deleted_at is null
       and (broadcast_at is null or broadcast_at < now() - interval '5 seconds')
     returning is_broadcasting, broadcast_lat, broadcast_lon, broadcast_at, broadcast_started_at`,
    [req.auth.profile.id, ROLES.THELA_VENDOR, Number(lat), Number(lng)],
  );
  if (!rows[0]) {
    throw new AppError("Location is updating too quickly. Please wait a moment and try again.", 429, "THELA_LOCATION_RATE_LIMITED");
  }
  if (!current[0].is_broadcasting) {
    const { rows: followers } = await query(
      "select follower_user_id from thela_followers where thela_user_id=$1",
      [req.auth.profile.id],
    );
    await notifyNearbyThela({
      thelaUserId: req.auth.profile.id,
      thelaName: req.auth.profile.full_name || "A street cart you follow",
      customerIds: followers.map((row) => row.follower_user_id),
    }).catch(() => null);
  }
  res.json({ success: true, data: {
    isBroadcasting: rows[0].is_broadcasting,
    lat: Number(rows[0].broadcast_lat),
    lng: Number(rows[0].broadcast_lon),
    locationUpdatedAt: rows[0].broadcast_at,
    broadcastStartedAt: rows[0].broadcast_started_at,
  } });
}));

router.post("/:thelaUserId/follow", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  if (String(req.auth.profile.id) === String(req.params.thelaUserId)) {
    throw new AppError("You cannot follow your own street cart.", 400, "THELA_SELF_FOLLOW");
  }
  const { rows: vendor } = await query(
    "select id from profiles where id=$1 and default_role=$2 and deleted_at is null",
    [req.params.thelaUserId, ROLES.THELA_VENDOR],
  );
  if (!vendor[0]) throw new AppError("Street cart not found.", 404, "THELA_NOT_FOUND");
  const { rows } = await query(
    `insert into thela_followers(thela_user_id, follower_user_id) values($1,$2)
     on conflict(thela_user_id, follower_user_id) do update set thela_user_id=excluded.thela_user_id
     returning id, thela_user_id, follower_user_id, created_at`,
    [req.params.thelaUserId, req.auth.profile.id],
  );
  res.status(201).json({ success: true, data: rows[0] });
}));

router.delete("/:thelaUserId/follow", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  await query("delete from thela_followers where thela_user_id=$1 and follower_user_id=$2", [
    req.params.thelaUserId,
    req.auth.profile.id,
  ]);
  res.json({ success: true, data: { following: false } });
}));

router.post("/:thelaUserId/stop-requests", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.body || {};
  if (!validCoordinate(latitude, -90, 90) || !validCoordinate(longitude, -180, 180)) {
    throw new AppError("Share your current location to request a nearby stop.", 400, "THELA_STOP_LOCATION_REQUIRED");
  }
  const { rows: nearby } = await query(
    `select p.id from profiles p
      where p.id=$1 and p.default_role=$2 and p.is_broadcasting=true
        and p.broadcast_at > now() - interval '3 minutes'
        and 6371 * 2 * asin(sqrt(
          power(sin(radians((p.broadcast_lat::numeric-$3::numeric)/2)),2) +
          cos(radians($3::numeric))*cos(radians(p.broadcast_lat::numeric))*
          power(sin(radians((p.broadcast_lon::numeric-$4::numeric)/2)),2)
        )) <= 10`,
    [req.params.thelaUserId, ROLES.THELA_VENDOR, Number(latitude), Number(longitude)],
  );
  if (!nearby[0]) throw new AppError("This street cart is no longer broadcasting nearby.", 409, "THELA_NOT_NEARBY");

  const { rows } = await query(
    `insert into thela_stop_requests(thela_user_id, customer_user_id, customer_lat, customer_lon)
     select $1,$2,$3,$4
     where not exists (
       select 1 from thela_stop_requests
       where thela_user_id=$1 and customer_user_id=$2 and status='pending'
         and created_at > now() - interval '30 minutes'
     )
     returning id, thela_user_id, customer_user_id, status, created_at`,
    [req.params.thelaUserId, req.auth.profile.id, Number(latitude), Number(longitude)],
  );
  if (!rows[0]) throw new AppError("You already have a stop request waiting for this cart.", 409, "THELA_STOP_REQUEST_PENDING");
  await notifyThelaStop({ thelaUserId: req.params.thelaUserId, customerName: req.auth.profile.full_name || "A nearby customer" }).catch(() => null);
  res.status(201).json({ success: true, data: rows[0] });
}));

export default router;
