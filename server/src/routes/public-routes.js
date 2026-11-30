import { Router } from "express";
import authRoutes from "./auth-routes.js";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { getPublicProducts } from "../controllers/product-controller.js";
import { getPublicCategories } from "../controllers/category-controller.js";
import { createCookieConsent } from "../controllers/cookie-consent-controller.js";
import { getPublicStores } from "../controllers/store-controller.js";
import { withTransaction } from "../db/transaction.js";
import { loadBusinessConfig } from "../services/config-service.js";
import { getReviews } from "../controllers/engagement-controller.js";
import { getBarcodeProducts, getFlashDeals } from "../controllers/marketing-controller.js";
import { searchCatalog } from "../controllers/search-controller.js";
import {
  getBlipScore,
  getDonationSummary,
  getGroupBuys,
  getNeighborhoodActivityFeed,
  getStoreEvents,
} from "../controllers/local-feature-controller.js";
import { getPlatformConfigRows } from "../services/platform-config-service.js";
import { lookupPublicTicket } from "../services/order-ticket-service.js";
import { notifyCriticalErrorTelegram } from "../services/alert-service.js";
import { redactOperationsText } from "../services/operations-incident-service.js";
import {
  createCommunityPost,
  getCommunityPost,
  likeCommunityPost,
  listCommunityPosts,
} from "../services/community-service.js";

const router = Router();

router.get("/grievance-officer", asyncHandler(async (_req, res) => {
  res.json({ success: true, data: {
    name: env.grievanceOfficerName,
    designation: env.grievanceOfficerDesignation,
    email: env.grievanceOfficerEmail,
    phone: env.grievanceOfficerPhone,
    acknowledgementHours: 48,
  } });
}));
router.get("/tickets/:ticketNumber", asyncHandler(async (req, res) => {
  const data = await lookupPublicTicket(req.params.ticketNumber);
  res.json({ success: true, data });
}));

router.get("/auth/widget-config", asyncHandler(async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const widgetId = env.msg91WidgetId || "";
  const tokenAuth = env.msg91WidgetTokenAuth || "";
  res.json({
    success: true,
    data: { configured: Boolean(widgetId && tokenAuth), widgetId, tokenAuth },
  });
}));

router.use("/auth", authRoutes);
router.get("/stores", asyncHandler(getPublicStores));
router.get("/products", asyncHandler(getPublicProducts));
router.get("/categories", asyncHandler(getPublicCategories));
router.get("/reviews", asyncHandler(getReviews));
router.get("/flash-deals", asyncHandler(getFlashDeals));
router.get("/barcode/:code", asyncHandler(getBarcodeProducts));
router.get("/search", asyncHandler(searchCatalog));
router.get("/neighborhood/activity", asyncHandler(getNeighborhoodActivityFeed));
router.get("/neighborhood/blipscore", asyncHandler(getBlipScore));
router.get("/store-events", asyncHandler(getStoreEvents));
router.get("/group-buys", asyncHandler(getGroupBuys));
router.get("/donations/summary", asyncHandler(getDonationSummary));
router.get("/announcements", asyncHandler(async (req, res) => {
  const config = await withTransaction((client) => loadBusinessConfig(client));
  if (!config.featureFlags.announcement_banner_enabled) {
    return res.json({ success: true, data: [] });
  }

  const { rows } = await query(
    `
      select id, title, body, starts_at, ends_at
      from platform_announcements
      where is_active = true
        and starts_at <= now()
        and (ends_at is null or ends_at >= now())
      order by starts_at desc
      limit 3
    `,
  );
  return res.json({ success: true, data: rows });
}));
router.post("/cookie-consents", asyncHandler(createCookieConsent));
router.get("/service-areas", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select id, city, state, country, center_lat, center_lng, radius_km from approved_locations where active=true order by city asc",
  );
  res.json({ success: true, data: rows });
}));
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
router.post("/community/posts/:id/like", asyncHandler(async (req, res) => {
  const likeCount = await likeCommunityPost(req.params.id);
  res.json({ success: true, data: { like_count: likeCount } });
}));
router.post("/community/posts", asyncHandler(async (req, res) => {
  // Light auth: if a session/profile exists use it, otherwise allow anonymous with provided name
  const authorName = req.auth?.profile?.full_name || req.body?.authorName || "BlipOut User";
  const data = await createCommunityPost({
    title: req.body.title,
    body: req.body.body,
    authorName,
    tags: req.body.tags,
  });
  res.status(201).json({ success: true, data });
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

router.post("/csp-report", asyncHandler(async (req, res) => {
  const report = req.body?.["csp-report"] || req.body?.cspReport || req.body || {};
  await query(
    `
      insert into csp_violations (
        request_id,
        document_uri,
        violated_directive,
        effective_directive,
        blocked_uri,
        source_file,
        line_number,
        column_number,
        user_agent
      )
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    `,
    [
      req.context?.requestId || null,
      String(report["document-uri"] || report.documentURI || "").slice(0, 1000) || null,
      String(report["violated-directive"] || report.violatedDirective || "").slice(0, 300) || null,
      String(report["effective-directive"] || report.effectiveDirective || "").slice(0, 300) || null,
      String(report["blocked-uri"] || report.blockedURI || "").slice(0, 1000) || null,
      String(report["source-file"] || report.sourceFile || "").slice(0, 1000) || null,
      Number.isFinite(Number(report["line-number"] || report.lineNumber))
        ? Number(report["line-number"] || report.lineNumber)
        : null,
      Number.isFinite(Number(report["column-number"] || report.columnNumber))
        ? Number(report["column-number"] || report.columnNumber)
        : null,
      String(req.headers["user-agent"] || "").slice(0, 1000) || null,
    ],
  );

  res.status(204).send();
}));

router.post("/error-report", asyncHandler(async (req, res) => {
  const body = req.body || {};
  const message = redactOperationsText(String(body.message || "Frontend error")).slice(0, 800);
  const stack = body.stack ? redactOperationsText(body.stack).slice(0, 1200) : null;
  const source = redactOperationsText(String(body.source || "frontend")).slice(0, 80);
  const route = redactOperationsText(String(body.route || "")).slice(0, 250);
  const severity = String(body.severity || "medium").slice(0, 40);
  const metadata = {
    componentStack: body.componentStack ? redactOperationsText(body.componentStack).slice(0, 1200) : null,
    userRole: ["customer", "store_owner", "admin"].includes(body.userRole) ? body.userRole : null,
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

  await notifyCriticalErrorTelegram({ source: `frontend:${source}`, code: `FRONTEND_${severity.toUpperCase()}`,
    message, method: "FRONTEND", path: route }).catch(() => null);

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
