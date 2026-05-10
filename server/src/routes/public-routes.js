import { Router } from "express";
import authRoutes from "./auth-routes.js";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth } from "../middleware/auth.js";
import { getPublicProducts } from "../controllers/product-controller.js";
import { getPublicStores } from "../controllers/store-controller.js";
import { withTransaction } from "../db/transaction.js";
import { loadBusinessConfig } from "../services/config-service.js";
import { getReviews } from "../controllers/engagement-controller.js";
import { getPlatformConfigRows } from "../services/platform-config-service.js";
import {
  getCommunityPost,
  listCommunityPosts,
} from "../services/community-service.js";
import { notifyThelaStop } from "../services/notification-service.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.use("/auth", authRoutes);
router.get("/stores", asyncHandler(getPublicStores));
router.get("/products", asyncHandler(getPublicProducts));
router.get("/reviews", asyncHandler(getReviews));
router.get("/community/posts", asyncHandler(async (req, res) => {
  const data = await listCommunityPosts({
    page: req.query.page,
    limit: req.query.limit,
    tag: req.query.tag,
  });
  res.json({ success: true, data });
}));
router.get("/community/posts/:id", asyncHandler(async (req, res) => {
  const data = await getCommunityPost(req.params.id);
  res.json({ success: true, data });
}));
router.get("/config", asyncHandler(async (req, res) => {
  const config = await withTransaction((client) => loadBusinessConfig(client));
  const platformRows = await getPlatformConfigRows();
  const platformConfig = platformRows.reduce((accumulator, row) => {
    accumulator[row.key] = row.parsed_value;
    return accumulator;
  }, {});

  res.json({
    success: true,
    data: {
      featureFlags: config.featureFlags,
      appSettings: config.appSettings,
      platformConfig,
    },
  });
}));
router.get("/push/vapid-key", asyncHandler(async (req, res) => {
  res.json({ success: true, data: { key: env.vapidPublicKey || "" } });
}));

router.post("/error-report", asyncHandler(async (req, res) => {
  const body = req.body || {};
  const message = String(body.message || "Frontend error").slice(0, 800);
  const stack = body.stack ? String(body.stack).slice(0, 4000) : null;
  const source = String(body.source || "frontend").slice(0, 80);
  const route = String(body.route || "").slice(0, 500);
  const severity = String(body.severity || "medium").slice(0, 40);
  const metadata = {
    ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}),
    componentStack: body.componentStack ? String(body.componentStack).slice(0, 4000) : null,
    userRole: body.userRole || null,
    userId: body.userId || null,
    userAgent: req.headers["user-agent"] || null,
  };

  await query(
    `
      insert into app_error_events (
        request_id, method, path, status_code, code, message, stack, metadata_json
      )
      values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
    `,
    [
      req.context?.requestId || null,
      "FRONTEND",
      route || "/frontend",
      0,
      `FRONTEND_${severity.toUpperCase()}`,
      `[${source}] ${message}`,
      stack,
      JSON.stringify(metadata),
    ],
  );

  res.status(202).json({ success: true });
}));

router.get("/geocoding/search", asyncHandler(async (req, res) => {
  const queryText = String(req.query.q || "").trim();
  const limit = Math.min(Math.max(Number(req.query.limit || 5), 1), 10);

  if (!queryText) {
    res.json({ success: true, data: [] });
    return;
  }

  const url = new URL("/search", env.nominatimBaseUrl);
  url.searchParams.set("q", queryText);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("addressdetails", "1");

  const response = await fetch(url, {
    headers: {
      "User-Agent": env.nominatimUserAgent,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error("Geocoding lookup failed.");
  }

  const data = await response.json();
  res.json({
    success: true,
    data: (data || []).map((result) => ({
      lat: Number(result.lat),
      lon: Number(result.lon),
      display_name: result.display_name,
      address: result.address || {},
    })),
  });
}));
router.post("/waitlist", asyncHandler(async (req, res) => {
  const { location, contact } = req.body || {};

  if (!contact) {
    res.status(400).json({ success: false, error: "Contact required" });
    return;
  }

  await query(
    `
      insert into waitlist (contact, location_json, created_at)
      values ($1, $2::jsonb, now())
      on conflict (contact) do update
      set location_json = excluded.location_json
    `,
    [contact, JSON.stringify(location || {})]
  );

  res.json({ success: true });
}));

router.get("/thela/nearby", asyncHandler(async (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  const radiusKm = Math.min(Math.max(Number(req.query.radiusKm || 3), 0.1), 10);
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return res.status(400).json({ success: false, error: "lat and lon required" });
  }
  const { rows } = await query(
    `
      select
        p.id,
        p.full_name,
        p.broadcast_lat,
        p.broadcast_lon,
        p.broadcast_started_at,
        coalesce(count(pr.id) filter (where pr.deleted_at is null and pr.is_active = true), 0)::int as item_count,
        (
          6371000 * 2 * asin(
            sqrt(
              power(sin(radians((p.broadcast_lat::numeric - $1::numeric) / 2)), 2) +
              cos(radians($1::numeric)) *
              cos(radians(p.broadcast_lat::numeric)) *
              power(sin(radians((p.broadcast_lon::numeric - $2::numeric) / 2)), 2)
            )
          )
        ) as distance_meters
      from profiles p
      left join stores s on s.owner_user_id = p.id and s.deleted_at is null
      left join products pr on pr.store_id = s.id
      where p.default_role='thela_vendor'
        and p.is_broadcasting=true
        and p.broadcast_lat is not null
        and p.broadcast_lon is not null
        and p.broadcast_started_at > now() - interval '4 hours'
      group by p.id
      having (
        6371000 * 2 * asin(
          sqrt(
            power(sin(radians((p.broadcast_lat::numeric - $1::numeric) / 2)), 2) +
            cos(radians($1::numeric)) *
            cos(radians(p.broadcast_lat::numeric)) *
            power(sin(radians((p.broadcast_lon::numeric - $2::numeric) / 2)), 2)
          )
        )
      ) <= $3::numeric
      order by distance_meters asc
      limit 50
    `,
    [lat, lon, radiusKm * 1000],
  );
  return res.json({
    success: true,
    data: rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      broadcastLat: Number(row.broadcast_lat),
      broadcastLon: Number(row.broadcast_lon),
      broadcastStartedAt: row.broadcast_started_at,
      distanceMeters: Number(row.distance_meters || 0),
      itemCount: Number(row.item_count || 0),
    })),
  });
}));

router.post("/thela/:thelaUserId/stop-request", requireAuth, asyncHandler(async (req, res) => {
  if (req.auth.profile.default_role !== ROLES.CUSTOMER) {
    return res.status(403).json({ success: false, error: "Customer account required" });
  }

  const { lat, lon } = req.body || {};
  const vendor = await query(
    `
      select id, full_name
      from profiles
      where id = $1
        and default_role='thela_vendor'
        and is_broadcasting=true
        and broadcast_started_at > now() - interval '4 hours'
      limit 1
    `,
    [req.params.thelaUserId],
  );

  if (!vendor.rowCount) {
    return res.status(404).json({ success: false, error: "Small vendor is not broadcasting right now." });
  }

  const existing = await query(
    `
      select *
      from thela_stop_requests
      where thela_user_id = $1
        and customer_user_id = $2
        and status = 'pending'
        and created_at > now() - interval '15 minutes'
      order by created_at desc
      limit 1
    `,
    [req.params.thelaUserId, req.auth.profile.id],
  );

  if (existing.rowCount) {
    return res.json({ success: true, data: existing.rows[0], meta: { duplicate: true } });
  }

  const created = await query(
    `
      insert into thela_stop_requests (
        thela_user_id,
        customer_user_id,
        customer_lat,
        customer_lon
      )
      values ($1,$2,$3,$4)
      returning *
    `,
    [
      req.params.thelaUserId,
      req.auth.profile.id,
      Number.isFinite(Number(lat)) ? Number(lat) : null,
      Number.isFinite(Number(lon)) ? Number(lon) : null,
    ],
  );

  void notifyThelaStop({
    thelaUserId: req.params.thelaUserId,
    customerName: req.auth.profile.full_name || "A nearby customer",
  }).catch(() => {});

  return res.status(201).json({ success: true, data: created.rows[0] });
}));

export default router;
