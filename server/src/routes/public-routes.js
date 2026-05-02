import { Router } from "express";
import authRoutes from "./auth-routes.js";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { getPublicProducts } from "../controllers/product-controller.js";
import { getPublicStores } from "../controllers/store-controller.js";
import { withTransaction } from "../db/transaction.js";
import { loadBusinessConfig } from "../services/config-service.js";
import { getReviews } from "../controllers/engagement-controller.js";
import { getPlatformConfigRows } from "../services/platform-config-service.js";

const router = Router();

router.use("/auth", authRoutes);
router.get("/stores", asyncHandler(getPublicStores));
router.get("/products", asyncHandler(getPublicProducts));
router.get("/reviews", asyncHandler(getReviews));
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
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return res.status(400).json({ success: false, error: "lat and lon required" });
  }
  const { rows } = await query(
    "select id, full_name, broadcast_lat, broadcast_lon from profiles where default_role='thela_vendor' and is_broadcasting=true",
    [],
  );
  const nearby = rows.filter((row) => {
    const dLat = (row.broadcast_lat - lat) * 111000;
    const dLon = (row.broadcast_lon - lon) * 111000 * Math.cos((lat * Math.PI) / 180);
    return Math.sqrt(dLat * dLat + dLon * dLon) <= 75;
  });
  return res.json({ success: true, data: nearby });
}));

router.post("/thela/:thelaUserId/follow", asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ success: false, error: "Auth required" });
  return res.status(501).json({ success: false, error: "Use authenticated /api/v1/thela endpoint" });
}));

export default router;
