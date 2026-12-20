import crypto from "crypto";
import { Router } from "express";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { sendNotification } from "../services/notification-service.js";
import {
  assertRazorpayConfigured,
  createRazorpayOrder,
  verifyRazorpaySignature,
} from "../services/razorpay-service.js";

const router = Router();

export const ARIA_CALL_NUMBER = "10000000";
const ALLOWED_SIGNALS = new Set(["offer", "answer", "ice", "end", "reject"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIXED_NUMBER_ROLES = new Set(["store_owner", "thela_vendor"]);
const CALL_PASS_AMOUNT_PAISE = 2900; // ₹29
const CALL_PASS_DAYS = 7;
const FREE_SAME_ROLE_DAILY_LIMIT = 5;
const PASS_SAME_ROLE_DAILY_LIMIT = 50;
const ORDER_CALL_24H_LIMIT = 24;

const OFF_APP_LEAK_RE = /(?:\+?\d[\d\s-]{8,}\d|whatsapp|whats\s*app|telegram|@\w+(?:ybl|oksbi|okaxis|okicici|paytm|upi)|pay\s*(?:me|directly|cash\s*outside|outside\s*app))/i;

function moderateCallReason(raw) {
  const text = String(raw || "").trim();
  if (!text) return { status: "clear", note: null };
  if (OFF_APP_LEAK_RE.test(text)) {
    return { status: "blocked", note: "Phone numbers, WhatsApp, UPI IDs, and off-app payment requests are not allowed." };
  }
  return { status: "clear", note: null };
}

function matrixCandidateNumber(matrixCode, attempt = 0) {
  const digest = crypto
    .createHmac("sha256", matrixCode || "blipout-mx")
    .update(`${Date.now()}:${attempt}:${crypto.randomBytes(4).toString("hex")}`)
    .digest();
  const val = digest.readUInt32BE(0) % 80000000;
  return String(20000000 + val);
}

async function ensureUserMatrixCode(userId) {
  const existing = await query(
    "select call_matrix_code from profiles where id = $1 and deleted_at is null",
    [userId],
  );
  if (existing.rows[0]?.call_matrix_code) return existing.rows[0].call_matrix_code;
  const code = `MX${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const updated = await query(
    "update profiles set call_matrix_code = coalesce(call_matrix_code, $2), updated_at = now() where id = $1 returning call_matrix_code",
    [userId, code],
  );
  return updated.rows[0]?.call_matrix_code || code;
}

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

async function hasActiveCallPass(userId) {
  const res = await query(
    "select call_pass_expires_at from profiles where id = $1 and call_pass_expires_at > now()",
    [userId],
  );
  return res.rows[0]?.call_pass_expires_at || null;
}

async function evaluateCallEligibility({ caller, callee, requestedType = "audio" }) {
  const callerRole = caller.default_role;
  const calleeRole = callee.default_role;
  const isAdmin = callerRole === "admin" || calleeRole === "admin";
  const involvesThela = callerRole === "thela_vendor" || calleeRole === "thela_vendor";
  const canVideo = isAdmin || involvesThela;

  if (requestedType === "video" && !canVideo) {
    return {
      canCall: false,
      canVideo: false,
      requiresPass: false,
      remainingCalls: 0,
      orderId: null,
      reason: "Video calling is only available with live Street Carts (Thelas).",
    };
  }

  if (isAdmin) {
    return { canCall: true, canVideo: true, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
  }

  // Customer <-> Store Owner: requires active order OR delivered within 7 days, capped at 24 calls / 24h per order
  const isCustomerStore = (callerRole === "customer" && calleeRole === "store_owner")
    || (callerRole === "store_owner" && calleeRole === "customer");
  if (isCustomerStore) {
    const customerId = callerRole === "customer" ? caller.id : callee.id;
    const storeOwnerId = callerRole === "store_owner" ? caller.id : callee.id;
    const orderRes = await query(
      `select o.id, o.status
         from orders o
         join stores s on s.id = o.store_id
        where o.user_id = $1
          and s.owner_user_id = $2
          and o.deleted_at is null
          and o.status <> 'cancelled'
          and (
            o.status in ('pending','confirmed','accepted','preparing','ready_for_pickup','store_handoff','out_for_delivery')
            or coalesce(o.delivered_at, o.updated_at) > now() - interval '7 days'
          )
        order by o.created_at desc
        limit 1`,
      [customerId, storeOwnerId],
    );
    const linkedOrder = orderRes.rows[0];
    if (!linkedOrder) {
      return {
        canCall: false,
        canVideo: false,
        requiresPass: false,
        remainingCalls: 0,
        orderId: null,
        reason: "Place an order with this store to unlock calling (stays open for 7 days after delivery).",
      };
    }
    const countRes = await query(
      `select count(*)::int as cnt
         from voice_calls
        where order_id = $1
          and created_at > now() - interval '24 hours'`,
      [linkedOrder.id],
    );
    const used = Number(countRes.rows[0]?.cnt || 0);
    const remaining = Math.max(0, ORDER_CALL_24H_LIMIT - used);
    if (remaining <= 0) {
      return {
        canCall: false,
        canVideo: false,
        requiresPass: false,
        remainingCalls: 0,
        orderId: linkedOrder.id,
        reason: `Daily limit of ${ORDER_CALL_24H_LIMIT} calls reached for this order. Try again later or ask Aria.`,
      };
    }
    return { canCall: true, canVideo: false, requiresPass: false, remainingCalls: remaining, orderId: linkedOrder.id, reason: null };
  }

  // Customer <-> Street Cart (Thela): requires stop request (24h) OR reservation (active / 7d)
  const isCustomerThela = (callerRole === "customer" && calleeRole === "thela_vendor")
    || (callerRole === "thela_vendor" && calleeRole === "customer");
  if (isCustomerThela) {
    const customerId = callerRole === "customer" ? caller.id : callee.id;
    const thelaId = callerRole === "thela_vendor" ? caller.id : callee.id;
    const linkRes = await query(
      `select exists (
          select 1 from thela_stop_requests
           where customer_user_id = $1 and thela_user_id = $2
             and created_at > now() - interval '24 hours'
       ) or exists (
          select 1 from thela_reservations
           where customer_user_id = $1 and thela_user_id = $2
             and (status = 'reserved' or created_at > now() - interval '7 days')
       ) as linked`,
      [customerId, thelaId],
    );
    if (!linkRes.rows[0]?.linked) {
      return {
        canCall: false,
        canVideo: true,
        requiresPass: false,
        remainingCalls: 0,
        orderId: null,
        reason: "Send a Stop Request or Reserve an item from this street cart to unlock voice/video calling.",
      };
    }
    return { canCall: true, canVideo: true, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
  }

  // Customer <-> Delivery Partner: active assigned order or delivered within 24h
  const isCustomerRider = (callerRole === "customer" && calleeRole === "local_mobility_provider")
    || (callerRole === "local_mobility_provider" && calleeRole === "customer");
  if (isCustomerRider) {
    const customerId = callerRole === "customer" ? caller.id : callee.id;
    const riderId = callerRole === "local_mobility_provider" ? caller.id : callee.id;
    const orderRes = await query(
      `select o.id
         from orders o
         join delivery_partners dp on dp.id = o.delivery_partner_id
        where o.user_id = $1
          and dp.user_id = $2
          and o.deleted_at is null
          and o.status <> 'cancelled'
          and (
            o.status in ('accepted','preparing','ready_for_pickup','store_handoff','out_for_delivery')
            or coalesce(o.delivered_at, o.updated_at) > now() - interval '24 hours'
          )
        order by o.created_at desc
        limit 1`,
      [customerId, riderId],
    );
    const linked = orderRes.rows[0];
    if (!linked) {
      return {
        canCall: false,
        canVideo: false,
        requiresPass: false,
        remainingCalls: 0,
        orderId: null,
        reason: "Calling a delivery partner is only available during an active delivery (or within 24h).",
      };
    }
    return { canCall: true, canVideo: false, requiresPass: false, remainingCalls: null, orderId: linked.id, reason: null };
  }

  // Same-role calls (customer↔customer, store↔store, thela↔thela, rider↔rider)
  if (callerRole === calleeRole) {
    const passExpiry = await hasActiveCallPass(caller.id);
    const limit = passExpiry ? PASS_SAME_ROLE_DAILY_LIMIT : FREE_SAME_ROLE_DAILY_LIMIT;
    const countRes = await query(
      `select count(*)::int as cnt
         from voice_calls c
         join profiles callee on callee.id = c.callee_user_id
        where c.caller_user_id = $1
          and callee.default_role = $2
          and c.created_at > now() - interval '24 hours'`,
      [caller.id, callerRole],
    );
    const used = Number(countRes.rows[0]?.cnt || 0);
    const remaining = Math.max(0, limit - used);
    if (remaining <= 0) {
      return {
        canCall: false,
        canVideo: canVideo,
        requiresPass: !passExpiry,
        remainingCalls: 0,
        orderId: null,
        reason: passExpiry
          ? `Fair-use limit (${limit} calls/day) reached. Please try again tomorrow.`
          : `Free limit of ${FREE_SAME_ROLE_DAILY_LIMIT} calls/day reached. Get the ₹29 / 7-day Call Pass for up to ${PASS_SAME_ROLE_DAILY_LIMIT} calls/day.`,
      };
    }
    return { canCall: true, canVideo, requiresPass: false, remainingCalls: remaining, orderId: null, reason: null };
  }

  // Store <-> Delivery Partner (same active order assignment)
  return { canCall: true, canVideo, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
}

router.get("/me", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const myRole = req.auth.profile.default_role;
  const isFixedNumber = FIXED_NUMBER_ROLES.has(myRole);
  const hideRecent = myRole === "store_owner";
  const callNumber = await ensureUserCallNumber(userId);
  const matrixCode = await ensureUserMatrixCode(userId);
  const passExpiry = await hasActiveCallPass(userId);

  let historyRows = [];
  if (!hideRecent) {
    const histRes = await query(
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
    historyRows = histRes.rows;
  }

  res.json({
    success: true,
    data: {
      callNumber,
      formatted: formatCallNumber(callNumber),
      matrixCode,
      isFixedNumber,
      canRotate: !isFixedNumber,
      hideRecent,
      role: myRole,
      callPassExpiresAt: passExpiry,
      hasActiveCallPass: Boolean(passExpiry),
      callPassPriceRupees: CALL_PASS_AMOUNT_PAISE / 100,
      callPassDays: CALL_PASS_DAYS,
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

router.post("/rotate-number", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const myRole = req.auth.profile.default_role;
  if (FIXED_NUMBER_ROLES.has(myRole)) {
    throw new AppError("Store and Street Cart BlipOut numbers are fixed so customers can always reach you.", 400, "CALL_NUMBER_FIXED");
  }
  const currentRes = await query("select call_number, call_matrix_code from profiles where id = $1", [userId]);
  const oldNumber = currentRes.rows[0]?.call_number;
  const matrixCode = currentRes.rows[0]?.call_matrix_code || await ensureUserMatrixCode(userId);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const nextNum = matrixCandidateNumber(matrixCode, attempt);
    if (nextNum === ARIA_CALL_NUMBER || nextNum === oldNumber) continue;
    try {
      const updated = await query(
        "update profiles set call_number = $2, call_number_rotated_at = now(), updated_at = now() where id = $1 returning call_number",
        [userId, nextNum],
      );
      if (updated.rows[0]?.call_number) {
        if (oldNumber) {
          await query(
            "insert into call_number_history (user_id, call_number, matrix_code) values ($1, $2, $3)",
            [userId, oldNumber, matrixCode],
          ).catch(() => null);
        }
        return res.json({
          success: true,
          data: {
            callNumber: updated.rows[0].call_number,
            formatted: formatCallNumber(updated.rows[0].call_number),
            matrixCode,
          },
        });
      }
    } catch (err) {
      if (err?.code !== "23505") throw err;
    }
  }
  throw new AppError("Could not rotate BlipOut number right now. Please retry.", 500, "CALL_NUMBER_ROTATE_FAILED");
}));

router.post("/pass/order", asyncHandler(async (req, res) => {
  assertRazorpayConfigured();
  const userId = req.auth.profile.id;
  const order = await createRazorpayOrder({
    amount: CALL_PASS_AMOUNT_PAISE,
    currency: "INR",
    receipt: `cpass_${String(userId).slice(0, 8)}_${Date.now()}`,
    notes: { purpose: "blipout_call_pass", userId: String(userId), days: String(CALL_PASS_DAYS) },
  });
  res.status(201).json({
    success: true,
    data: {
      id: order.id,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key: process.env.RAZORPAY_KEY_ID,
      days: CALL_PASS_DAYS,
    },
  });
}));

router.post("/pass/verify", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const orderId = String(req.body?.razorpay_order_id || "").trim();
  const paymentId = String(req.body?.razorpay_payment_id || "").trim();
  const signature = String(req.body?.razorpay_signature || "").trim();
  if (!orderId || !paymentId || !signature) {
    throw new AppError("Payment verification details are incomplete.", 400, "CALL_PASS_VERIFY_INVALID");
  }
  const ok = verifyRazorpaySignature({ orderId, paymentId, signature });
  if (!ok) {
    throw new AppError("Payment signature verification failed.", 400, "CALL_PASS_BAD_SIGNATURE");
  }

  const existing = await query(
    "select id, expires_at from call_pass_purchases where razorpay_payment_id = $1",
    [paymentId],
  );
  if (existing.rows[0]) {
    return res.json({ success: true, data: { expiresAt: existing.rows[0].expires_at, duplicate: true } });
  }

  const currentRes = await query(
    "select call_pass_expires_at from profiles where id = $1",
    [userId],
  );
  const currentExp = currentRes.rows[0]?.call_pass_expires_at;
  const baseMs = currentExp && new Date(currentExp).getTime() > Date.now()
    ? new Date(currentExp).getTime()
    : Date.now();
  const nextExpIso = new Date(baseMs + CALL_PASS_DAYS * 24 * 60 * 60 * 1000).toISOString();

  await query(
    `insert into call_pass_purchases (user_id, razorpay_order_id, razorpay_payment_id, amount_paise, days, expires_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [userId, orderId, paymentId, CALL_PASS_AMOUNT_PAISE, CALL_PASS_DAYS, nextExpIso],
  );
  await query(
    "update profiles set call_pass_expires_at = $2, updated_at = now() where id = $1",
    [userId, nextExpIso],
  );

  res.json({ success: true, data: { expiresAt: nextExpIso, duplicate: false } });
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
        canCall: true,
        canVideo: false,
        requiresPass: false,
        remainingCalls: null,
        reason: null,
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
  const eligibility = await evaluateCallEligibility({
    caller: req.auth.profile,
    callee: peer,
    requestedType: "audio",
  });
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
      ...eligibility,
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

  const modCheck = moderateCallReason(req.body?.reason);
  if (modCheck.status === "blocked") {
    throw new AppError(modCheck.note, 400, "CALL_MODERATION_BLOCKED");
  }

  const eligibility = await evaluateCallEligibility({
    caller: req.auth.profile,
    callee,
    requestedType: callType,
  });
  if (!eligibility.canCall) {
    throw new AppError(eligibility.reason || "This call is not allowed right now.", 403, eligibility.requiresPass ? "CALL_PASS_REQUIRED" : "CALL_NOT_ALLOWED");
  }

  const callerCallNumber = await ensureUserCallNumber(callerId);
  const callRes = await query(
    `insert into voice_calls (caller_user_id, callee_user_id, call_type, status, order_id, ai_approved, moderation_status, moderation_note)
     values ($1, $2, $3, 'ringing', $4, true, $5, $6)
     returning *`,
    [callerId, callee.id, callType, eligibility.orderId, modCheck.status, modCheck.note],
  );
  const call = callRes.rows[0];

  await query(
    `insert into voice_call_signals (call_id, sender_user_id, signal_type, payload_json)
     values ($1, $2, 'offer', $3::jsonb)`,
    [call.id, callerId, JSON.stringify({ sdp: offer })],
  );

  const callerName = req.auth.profile.full_name || "BlipOut User";
  const hideCallerNumberFromStore = callee.default_role === "store_owner";
  const recipientScope = callee.default_role === "store_owner" || callee.default_role === "thela_vendor" ? "VENDOR" : "USER";
  void sendNotification(recipientScope, callee.id, {
    title: `Incoming ${callType === "video" ? "video" : "voice"} call from ${callerName}`,
    body: hideCallerNumberFromStore
      ? "Order customer calling via BlipOut — tap to answer."
      : `BlipOut #${formatCallNumber(callerCallNumber)} — tap to answer.`,
    type: "direct_call",
    data: {
      event: "direct_call",
      callId: call.id,
      callType,
      callerNumber: hideCallerNumberFromStore ? null : formatCallNumber(callerCallNumber),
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
  const isStoreViewer = req.auth.profile.default_role === "store_owner";
  res.json({
    success: true,
    data: rows.map((row) => ({
      ...row,
      peer_call_number: isStoreViewer ? null : row.peer_call_number,
      peer_formatted: isStoreViewer ? "Order Customer" : formatCallNumber(row.peer_call_number),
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
