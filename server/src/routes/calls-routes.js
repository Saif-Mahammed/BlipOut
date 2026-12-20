import crypto from "crypto";
import { Router } from "express";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { sendNotification } from "../services/notification-service.js";

const router = Router();

export const ARIA_CALL_NUMBER = "10000000";
const ALLOWED_SIGNALS = new Set(["offer", "answer", "ice", "end", "reject"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeCallNumber(raw) {
  return String(raw || "").replace(/\D/g, "");
}

export function formatCallNumber(raw) {
  const digits = normalizeCallNumber(raw);
  if (digits.length === 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return digits;
}

async function ensureUserCallNumber(userId) {
  const existing = await query(
    "select call_number from profiles where id = $1 and deleted_at is null",
    [userId],
  );
  if (existing.rows[0]?.call_number) return existing.rows[0].call_number;

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const num = String(20000000 + crypto.randomInt(0, 80000000));
    if (num === ARIA_CALL_NUMBER) continue;
    try {
      const updated = await query(
        "update profiles set call_number = $2, updated_at = now() where id = $1 and call_number is null returning call_number",
        [userId, num],
      );
      if (updated.rows[0]?.call_number) return updated.rows[0].call_number;
      const recheck = await query("select call_number from profiles where id = $1", [userId]);
      if (recheck.rows[0]?.call_number) return recheck.rows[0].call_number;
    } catch (err) {
      if (err?.code !== "23505") throw err;
    }
  }
  throw new AppError("Could not assign a BlipOut call number. Please retry.", 500, "CALL_NUMBER_ASSIGN_FAILED");
}

function roleLabel(role) {
  if (role === "store_owner") return "Store";
  if (role === "thela_vendor") return "Street Cart";
  if (role === "local_mobility_provider") return "Delivery Partner";
  if (role === "admin") return "BlipOut Team";
  return "Customer";
}

router.get("/me", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const callNumber = await ensureUserCallNumber(userId);
  const { rows: historyRows } = await query(
    `select c.id,
            c.caller_user_id,
            c.callee_user_id,
            c.call_type,
            c.status,
            c.started_at,
            c.answered_at,
            c.ended_at,
            c.duration_seconds,
            case when c.caller_user_id = $1 then 'outgoing' else 'incoming' end as direction,
            case when c.caller_user_id = $1 then callee.id else caller.id end as peer_id,
            case when c.caller_user_id = $1
              then coalesce(nullif(callee.full_name, ''), 'BlipOut User')
              else coalesce(nullif(caller.full_name, ''), 'BlipOut User')
            end as peer_name,
            case when c.caller_user_id = $1 then callee.call_number else caller.call_number end as peer_call_number,
            case when c.caller_user_id = $1 then callee.default_role else caller.default_role end as peer_role
       from voice_calls c
       join profiles caller on caller.id = c.caller_user_id
       join profiles callee on callee.id = c.callee_user_id
      where c.caller_user_id = $1 or c.callee_user_id = $1
      order by c.created_at desc
      limit 25`,
    [userId],
  );

  res.json({
    success: true,
    data: {
      callNumber,
      formatted: formatCallNumber(callNumber),
      ariaNumber: formatCallNumber(ARIA_CALL_NUMBER),
      ariaRaw: ARIA_CALL_NUMBER,
      history: historyRows.map((row) => ({
        ...row,
        peer_formatted: formatCallNumber(row.peer_call_number),
        peer_role_label: roleLabel(row.peer_role),
      })),
    },
  });
}));

router.get("/lookup/:number", asyncHandler(async (req, res) => {
  const digits = normalizeCallNumber(req.params.number);
  if (digits.length !== 8) {
    throw new AppError("Enter a valid 8-digit BlipOut number.", 400, "INVALID_CALL_NUMBER");
  }
  if (digits === ARIA_CALL_NUMBER) {
    return res.json({
      success: true,
      data: {
        isAria: true,
        callNumber: ARIA_CALL_NUMBER,
        formatted: formatCallNumber(ARIA_CALL_NUMBER),
        name: "Aria · BlipOut AI",
        role: "ai",
        roleLabel: "AI Assistant",
      },
    });
  }

  const { rows } = await query(
    `select id, coalesce(nullif(full_name, ''), 'BlipOut User') as name, default_role, call_number
       from profiles
      where call_number = $1
        and deleted_at is null
        and coalesce(is_active, true) = true
      limit 1`,
    [digits],
  );
  if (!rows[0]) {
    throw new AppError("No BlipOut user found with that number.", 404, "CALL_NUMBER_NOT_FOUND");
  }
  const peer = rows[0];
  res.json({
    success: true,
    data: {
      isAria: false,
      id: peer.id,
      name: peer.name,
      role: peer.default_role,
      roleLabel: roleLabel(peer.default_role),
      callNumber: peer.call_number,
      formatted: formatCallNumber(peer.call_number),
    },
  });
}));

router.post("/dial", asyncHandler(async (req, res) => {
  const callerId = req.auth.profile.id;
  const digits = normalizeCallNumber(req.body?.toNumber);
  const callType = req.body?.callType === "video" ? "video" : "audio";
  const offer = req.body?.offer && typeof req.body.offer === "object" ? req.body.offer : null;

  if (digits.length !== 8) {
    throw new AppError("Enter a valid 8-digit BlipOut number.", 400, "INVALID_CALL_NUMBER");
  }
  if (digits === ARIA_CALL_NUMBER) {
    return res.json({ success: true, data: { isAria: true } });
  }
  if (!offer?.sdp) {
    throw new AppError("Call offer is missing. Please retry.", 400, "CALL_OFFER_REQUIRED");
  }

  const calleeRes = await query(
    `select id, coalesce(nullif(full_name, ''), 'BlipOut User') as name, default_role, call_number
       from profiles
      where call_number = $1
        and deleted_at is null
        and coalesce(is_active, true) = true
      limit 1`,
    [digits],
  );
  const callee = calleeRes.rows[0];
  if (!callee) {
    throw new AppError("No BlipOut user found with that number.", 404, "CALL_NUMBER_NOT_FOUND");
  }
  if (String(callee.id) === String(callerId)) {
    throw new AppError("You cannot call your own BlipOut number.", 400, "SELF_CALL_NOT_ALLOWED");
  }

  const callerCallNumber = await ensureUserCallNumber(callerId);
  const callRes = await query(
    `insert into voice_calls (caller_user_id, callee_user_id, call_type, status)
     values ($1, $2, $3, 'ringing')
     returning *`,
    [callerId, callee.id, callType],
  );
  const call = callRes.rows[0];

  await query(
    `insert into voice_call_signals (call_id, sender_user_id, signal_type, payload_json)
     values ($1, $2, 'offer', $3::jsonb)`,
    [call.id, callerId, JSON.stringify({ sdp: offer })],
  );

  const callerName = req.auth.profile.full_name || "BlipOut User";
  const recipientScope = callee.default_role === "store_owner" || callee.default_role === "thela_vendor" ? "VENDOR" : "USER";
  void sendNotification(recipientScope, callee.id, {
    title: `Incoming ${callType === "video" ? "video" : "voice"} call from ${callerName}`,
    body: `BlipOut #${formatCallNumber(callerCallNumber)} — tap to answer.`,
    type: "direct_call",
    data: {
      event: "direct_call",
      callId: call.id,
      callType,
      callerNumber: formatCallNumber(callerCallNumber),
    },
  }).catch(() => null);

  res.status(201).json({
    success: true,
    data: {
      call: {
        ...call,
        peer_id: callee.id,
        peer_name: callee.name,
        peer_role: callee.default_role,
        peer_role_label: roleLabel(callee.default_role),
        peer_call_number: callee.call_number,
        peer_formatted: formatCallNumber(callee.call_number),
      },
    },
  });
}));

router.get("/incoming", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const { rows } = await query(
    `select c.id,
            c.call_type,
            c.status,
            c.started_at,
            c.caller_user_id as peer_id,
            coalesce(nullif(p.full_name, ''), 'BlipOut User') as peer_name,
            p.default_role as peer_role,
            p.call_number as peer_call_number
       from voice_calls c
       join profiles p on p.id = c.caller_user_id
      where c.callee_user_id = $1
        and c.status = 'ringing'
        and c.created_at > now() - interval '60 seconds'
      order by c.created_at desc
      limit 5`,
    [userId],
  );
  res.json({
    success: true,
    data: rows.map((row) => ({
      ...row,
      peer_formatted: formatCallNumber(row.peer_call_number),
      peer_role_label: roleLabel(row.peer_role),
    })),
  });
}));

router.get("/:callId/signals", asyncHandler(async (req, res) => {
  const { callId } = req.params;
  if (!UUID_RE.test(callId)) throw new AppError("Invalid call ID.", 400, "INVALID_CALL_ID");
  const userId = req.auth.profile.id;

  const callRes = await query("select * from voice_calls where id = $1", [callId]);
  const call = callRes.rows[0];
  if (!call) throw new AppError("Call not found.", 404, "CALL_NOT_FOUND");
  if (String(call.caller_user_id) !== String(userId) && String(call.callee_user_id) !== String(userId)) {
    throw new AppError("Forbidden.", 403, "CALL_FORBIDDEN");
  }

  const { rows: signals } = await query(
    `select id, sender_user_id, signal_type, payload_json, created_at
       from voice_call_signals
      where call_id = $1
      order by created_at asc
      limit 200`,
    [callId],
  );

  res.json({ success: true, data: { call, signals } });
}));

router.post("/:callId/signal", asyncHandler(async (req, res) => {
  const { callId } = req.params;
  if (!UUID_RE.test(callId)) throw new AppError("Invalid call ID.", 400, "INVALID_CALL_ID");
  const userId = req.auth.profile.id;
  const signalType = String(req.body?.signalType || "").trim();
  if (!ALLOWED_SIGNALS.has(signalType)) {
    throw new AppError("Invalid call signal.", 400, "INVALID_SIGNAL_TYPE");
  }
  const payload = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};

  const callRes = await query("select * from voice_calls where id = $1", [callId]);
  const call = callRes.rows[0];
  if (!call) throw new AppError("Call not found.", 404, "CALL_NOT_FOUND");
  if (String(call.caller_user_id) !== String(userId) && String(call.callee_user_id) !== String(userId)) {
    throw new AppError("Forbidden.", 403, "CALL_FORBIDDEN");
  }

  const { rows: inserted } = await query(
    `insert into voice_call_signals (call_id, sender_user_id, signal_type, payload_json)
     values ($1, $2, $3, $4::jsonb)
     returning id, sender_user_id, signal_type, payload_json, created_at`,
    [callId, userId, signalType, JSON.stringify(payload)],
  );

  if (signalType === "answer") {
    await query(
      `update voice_calls
          set status = 'active',
              answered_at = coalesce(answered_at, now()),
              updated_at = now()
        where id = $1 and status = 'ringing'`,
      [callId],
    );
  } else if (signalType === "reject") {
    await query(
      `update voice_calls
          set status = 'rejected',
              ended_at = coalesce(ended_at, now()),
              updated_at = now()
        where id = $1 and status in ('ringing', 'active')`,
      [callId],
    );
  } else if (signalType === "end") {
    await query(
      `update voice_calls
          set status = case when answered_at is null and caller_user_id = $2 then 'missed' else 'ended' end,
              ended_at = coalesce(ended_at, now()),
              duration_seconds = case
                when answered_at is not null
                  then greatest(0, floor(extract(epoch from (now() - answered_at)))::int)
                else 0
              end,
              updated_at = now()
        where id = $1 and status in ('ringing', 'active')`,
      [callId, userId],
    );
  }

  res.status(201).json({ success: true, data: inserted[0] });
}));

export default router;
