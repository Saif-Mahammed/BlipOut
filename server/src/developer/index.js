import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { getLivenessStatus, getReadinessStatus } from "../services/health-service.js";

const router = Router();
const sessions = new Map();

const UPDATE_PRIORITIES = new Set(["low", "normal", "high", "critical"]);
const INCIDENT_STATUSES = new Set(["open", "investigating", "monitoring", "resolved"]);
const INCIDENT_SEVERITIES = new Set(["low", "medium", "high", "critical"]);

function normalize(value, allowed, fallback) {
  const next = String(value || fallback).trim().toLowerCase();
  return allowed.has(next) ? next : fallback;
}

function requireConfigured(req, res, next) {
  if (!env.developerPortalPasswordHash) {
    return res.status(503).json({
      success: false,
      error: "Developer portal not configured",
    });
  }
  return next();
}

function requireSession(req, res, next) {
  const token = req.cookies?.blipout_developer || req.headers["x-developer-token"];
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  req.developerSession = sessions.get(token);
  return next();
}

function wantsHtml(req) {
  return !req.is("application/json") && req.accepts("html");
}

router.use(requireConfigured);

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (username !== env.developerPortalUsername) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }

  const valid = await bcrypt.compare(String(password || ""), env.developerPortalPasswordHash);
  if (!valid) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }

  const token = randomUUID();
  sessions.set(token, { username, at: Date.now() });
  res.cookie("blipout_developer", token, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 8 * 3600 * 1000,
  });
  if (wantsHtml(req)) {
    return res.redirect(303, "/developer-portal/panel?signedIn=1");
  }
  return res.json({ success: true, data: { token } });
});

router.post("/logout", (req, res) => {
  const token = req.cookies?.blipout_developer;
  if (token) sessions.delete(token);
  res.clearCookie("blipout_developer");
  res.json({ success: true });
});

router.use(requireSession);

router.get("/overview", async (req, res) => {
  const [health, readiness, support, incidents, errors, updates] = await Promise.all([
    getLivenessStatus(),
    getReadinessStatus(),
    query("select count(*)::int as n from support_tickets where status not in ('resolved','closed')"),
    query("select count(*)::int as n from developer_incidents where status!='resolved'"),
    query("select count(*)::int as n from app_error_events where created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from developer_updates where created_at > now() - interval '7 days'"),
  ]);

  res.json({
    success: true,
    data: {
      health,
      readiness,
      openSupportTickets: support.rows[0]?.n || 0,
      activeIncidents: incidents.rows[0]?.n || 0,
      errors24h: errors.rows[0]?.n || 0,
      updates7d: updates.rows[0]?.n || 0,
      appVersion: env.appVersion,
      nodeEnv: env.nodeEnv,
    },
  });
});

router.get("/updates", async (req, res) => {
  const { rows } = await query(
    "select * from developer_updates order by created_at desc limit 50",
  );
  res.json({ success: true, data: rows });
});

router.post("/updates", async (req, res) => {
  const body = req.body || {};
  if (!body.title || !body.body) {
    return res.status(400).json({ success: false, error: "title and body required" });
  }
  const { rows } = await query(
    `insert into developer_updates (title, body, priority, published_by)
     values ($1,$2,$3,$4)
     returning *`,
    [
      body.title,
      body.body,
      normalize(body.priority, UPDATE_PRIORITIES, "normal"),
      req.developerSession.username,
    ],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.get("/incidents", async (req, res) => {
  const { rows } = await query(
    "select * from developer_incidents order by case severity when 'critical' then 1 when 'high' then 2 when 'medium' then 3 else 4 end, created_at desc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.post("/incidents", async (req, res) => {
  const body = req.body || {};
  if (!body.title || !body.summary) {
    return res.status(400).json({ success: false, error: "title and summary required" });
  }
  const { rows } = await query(
    `insert into developer_incidents (title, severity, status, source, summary)
     values ($1,$2,$3,$4,$5)
     returning *`,
    [
      body.title,
      normalize(body.severity, INCIDENT_SEVERITIES, "medium"),
      normalize(body.status, INCIDENT_STATUSES, "open"),
      body.source || "developer",
      body.summary,
    ],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/incidents/:incidentId", async (req, res) => {
  const body = req.body || {};
  const fields = [];
  const values = [];
  if (typeof body.status !== "undefined") {
    const status = normalize(body.status, INCIDENT_STATUSES, "open");
    values.push(status);
    fields.push(`status=$${values.length}`);
    if (status === "resolved") fields.push("resolved_at=coalesce(resolved_at, now())");
  }
  if (typeof body.severity !== "undefined") {
    values.push(normalize(body.severity, INCIDENT_SEVERITIES, "medium"));
    fields.push(`severity=$${values.length}`);
  }
  if (typeof body.resolutionNote !== "undefined") {
    values.push(body.resolutionNote || null);
    fields.push(`resolution_note=$${values.length}`);
  }
  if (!fields.length) {
    return res.status(400).json({ success: false, error: "No incident fields supplied" });
  }
  fields.push("updated_at=now()");
  values.push(req.params.incidentId);
  const { rows } = await query(
    `update developer_incidents set ${fields.join(", ")} where id=$${values.length} returning *`,
    values,
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Incident not found" });
  }
  res.json({ success: true, data: rows[0] });
});

router.get("/errors", async (req, res) => {
  const { rows } = await query(
    `select id, request_id, method, path, status_code, code, message, created_at
     from app_error_events
     order by created_at desc
     limit 100`,
  );
  res.json({ success: true, data: rows });
});

export default router;
