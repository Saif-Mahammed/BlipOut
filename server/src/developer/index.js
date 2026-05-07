import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { getLivenessStatus, getReadinessStatus } from "../services/health-service.js";

const router = Router();
const sessions = new Map();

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
  const normalizedUsername = String(username || "").trim().toLowerCase();
  const staff = await query(
    `select id, username, display_name, password_hash
     from portal_staff
     where panel='developer' and username=$1 and is_active=true`,
    [normalizedUsername],
  );

  let sessionUser = null;
  if (staff.rows.length) {
    const row = staff.rows[0];
    const valid = await bcrypt.compare(String(password || ""), row.password_hash);
    if (valid) {
      sessionUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        panel: "developer",
      };
      await query("update portal_staff set last_login_at=now(), updated_at=now() where id=$1", [row.id]);
    }
  }

  if (!sessionUser && normalizedUsername === env.developerPortalUsername) {
    const valid = await bcrypt.compare(String(password || ""), env.developerPortalPasswordHash);
    if (valid) {
      sessionUser = {
        username: env.developerPortalUsername,
        displayName: "Legacy Developer",
        panel: "developer",
      };
    }
  }

  if (!sessionUser) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  const token = randomUUID();
  sessions.set(token, { ...sessionUser, at: Date.now() });
  res.cookie("blipout_developer", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 8 * 3600 * 1000,
  });
  if (wantsHtml(req)) {
    return res.redirect(303, "/developer-portal/panel?signedIn=1");
  }
  return res.json({ success: true, data: { token, user: sessionUser } });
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
    `select *
     from developer_updates
     where assigned_staff_id is null
        or assigned_staff_id=$1
        or assigned_username=$2
     order by
       case status when 'open' then 1 when 'in_progress' then 2 when 'done' then 3 else 4 end,
       due_date nulls last,
       created_at desc
     limit 50`,
    [req.developerSession.id || null, req.developerSession.username || null],
  );
  res.json({ success: true, data: rows });
});

router.post("/updates", (req, res) => {
  res.status(403).json({
    success: false,
    error: "Developer updates are dispatched from the admin center.",
  });
});

router.patch("/updates/:updateId/status", async (req, res) => {
  const status = normalize(req.body?.status, new Set(["open", "in_progress", "done"]), "open");
  const { rows } = await query(
    `update developer_updates
     set status=$2,
         updated_at=now()
     where id=$1
       and (
         assigned_staff_id is null
         or assigned_staff_id=$3
         or assigned_username=$4
       )
     returning *`,
    [
      req.params.updateId,
      status,
      req.developerSession.id || null,
      req.developerSession.username || null,
    ],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Developer update not found" });
  }
  res.json({ success: true, data: rows[0] });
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
