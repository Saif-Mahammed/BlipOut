import crypto from "crypto";
import { Router } from "express";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { sendNotification } from "../services/notification-service.js";
import { chatPhotoUpload } from "../middleware/upload.js";
import {
  alertTelegramModeration,
  getCallModerationConfig,
  moderateMessageText,
} from "../services/moderation-service.js";
import {
  ORDER_REQUIRED_MSG,
  STORE_CONTACT_ORDER_SQL,
  assertStoreContactOrder,
  findEligibleStoreOrder,
  hasAnyEligibleOrderForCustomer,
} from "../services/store-order-access.js";
import {
  assertRazorpayConfigured,
  createRazorpayOrder,
  verifyRazorpaySignature,
} from "../services/razorpay-service.js";

const router = Router();

export const ARIA_CALL_NUMBER = "10000000";
const ALLOWED_SIGNALS = new Set(["offer", "answer", "ice", "end", "reject"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Only store owners keep a fixed BlipOut number; customers, thelas, and delivery partners rotate numbers safely.
const FIXED_NUMBER_ROLES = new Set(["store_owner"]);
const DIAL_ALLOWED_ROLES = new Set(["customer", "store_owner", "thela_vendor", "local_mobility_provider", "admin"]);
const ALLOWED_USER_CALL_REASONS = new Map([
  ["order_delivery", "Order / Delivery coordination"],
  ["family_pickup", "Family / Pickup help"],
  ["group_buy", "Group buy / Split order"],
  ["neighborhood_help", "Neighborhood help"],
]);
const CALL_PASS_AMOUNT_PAISE = 2900; // ₹29
const CALL_PASS_DAYS = 7;
const FREE_SAME_ROLE_DAILY_LIMIT = 5;
const PASS_SAME_ROLE_DAILY_LIMIT = 50;
const ORDER_CALL_24H_LIMIT = 24;
const THELA_CALL_RADIUS_METERS = 200;

function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(h));
}

function moderateCallReason(raw) {
  return moderateMessageText(raw);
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

async function rotateUserNumberIfIdle(userId) {
  try {
    const roleRes = await query("select default_role, call_number, call_matrix_code from profiles where id = $1 and deleted_at is null", [userId]);
    const row = roleRes.rows[0];
    if (!row || FIXED_NUMBER_ROLES.has(row.default_role) || row.default_role === "admin") return null;
    const busyRes = await query(
      "select 1 from voice_calls where (caller_user_id = $1 or callee_user_id = $1) and status in ('ringing','active') limit 1",
      [userId],
    );
    if (busyRes.rowCount > 0) return null;
    const matrixCode = row.call_matrix_code || await ensureUserMatrixCode(userId);
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const nextNum = matrixCandidateNumber(matrixCode, attempt);
      if (nextNum === ARIA_CALL_NUMBER || nextNum === row.call_number) continue;
      try {
        const updated = await query(
          "update profiles set call_number = $2, call_number_rotated_at = now(), updated_at = now() where id = $1 returning call_number",
          [userId, nextNum],
        );
        if (updated.rows[0]?.call_number) {
          if (row.call_number) {
            await query(
              "insert into call_number_history (user_id, call_number, matrix_code) values ($1, $2, $3)",
              [userId, row.call_number, matrixCode],
            ).catch(() => null);
          }
          return updated.rows[0].call_number;
        }
      } catch (err) {
        if (err?.code !== "23505") throw err;
      }
    }
  } catch { /* non-fatal auto-rotation */ }
  return null;
}

async function translateViaOpenAi(text, targetLang = "en") {
  const clean = String(text || "").trim();
  if (!clean || !process.env.OPENAI_API_KEY) return clean;
  const langNames = {
    en: "English", te: "Telugu", hi: "Hindi", ur: "Urdu",
    kn: "Kannada", ml: "Malayalam", ta: "Tamil",
  };
  const targetName = langNames[targetLang] || "English";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        max_tokens: 140,
        temperature: 0.1,
        messages: [
          { role: "system", content: `Translate concisely into natural ${targetName}. Return ONLY the translated text.` },
          { role: "user", content: clean },
        ],
      }),
    });
    clearTimeout(timer);
    if (!resp.ok) return clean;
    const json = await resp.json();
    return json?.choices?.[0]?.message?.content?.trim() || clean;
  } catch {
    return clean;
  }
}

async function hasActiveCallPass(userId) {
  const res = await query(
    "select call_pass_expires_at from profiles where id = $1 and call_pass_expires_at > now()",
    [userId],
  );
  return res.rows[0]?.call_pass_expires_at || null;
}

async function evaluateCallEligibility({ caller, callee, requestedType = "audio", callerCoords = null, storeId = null }) {
  const callerRole = caller.default_role;
  const calleeRole = callee.default_role;
  const isAdmin = callerRole === "admin" || calleeRole === "admin";
  const cfg = await getCallModerationConfig();

  if (!isAdmin && cfg.calls_enabled === "false") {
    return {
      canCall: false,
      canVideo: false,
      requiresPass: false,
      remainingCalls: 0,
      orderId: null,
      reason: "In-app calling is temporarily paused by BlipOut Admin. Please use chat or Aria Relay.",
    };
  }

  // Video calling allowed for live Street Carts (Thelas), Delivery Partners, and Admin (unless disabled in Telegram)
  const involvesVideoRole = ["thela_vendor", "local_mobility_provider"].includes(callerRole)
    || ["thela_vendor", "local_mobility_provider"].includes(calleeRole);
  const videoEnabledGlobally = cfg.video_calls_enabled !== "false";
  const canVideo = isAdmin || (videoEnabledGlobally && involvesVideoRole);

  if (!DIAL_ALLOWED_ROLES.has(callerRole)) {
    return {
      canCall: false,
      canVideo: false,
      requiresPass: false,
      remainingCalls: 0,
      orderId: null,
      reason: "Outbound calling is disabled for Store and Street Cart accounts. Customers can call you for active orders or nearby stops.",
    };
  }

  // Store owners may ONLY place outbound calls to Delivery Partners (never customers, other stores, or street carts)
  if (callerRole === "store_owner") {
    if (calleeRole === "store_owner") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Store-to-store calling is disabled." };
    }
    if (calleeRole === "thela_vendor") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Store-to-street-cart calling is disabled." };
    }
    if (calleeRole === "customer") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Stores can only dial delivery partners (customers can call you for active orders)." };
    }
    if (calleeRole === "local_mobility_provider") {
      const linkRes = await query(
        `select o.id
           from orders o
           join stores s on s.id = o.store_id
           join delivery_partners dp on dp.id = o.delivery_partner_id
          where s.owner_user_id = $1
            and dp.user_id = $2
            and o.deleted_at is null
            and o.status <> 'cancelled'
            and (
              o.status in ('pending','confirmed','accepted','preparing','ready_for_pickup','store_handoff','out_for_delivery')
              or coalesce(o.delivered_at, o.updated_at) > now() - interval '24 hours'
            )
          order by o.created_at desc
          limit 1`,
        [caller.id, callee.id],
      );
      const assignedViaStore = await query(
        `select 1
           from delivery_partners dp
           join stores s on s.id = dp.store_id
          where s.owner_user_id = $1
            and dp.user_id = $2
            and dp.status = 'approved'
          limit 1`,
        [caller.id, callee.id],
      );
      if (!linkRes.rows[0] && assignedViaStore.rowCount === 0) {
        return {
          canCall: false,
          canVideo: false,
          requiresPass: false,
          remainingCalls: 0,
          orderId: null,
          reason: "You can only call your store's delivery partners or partners assigned to an active order.",
        };
      }
      return { canCall: true, canVideo: videoEnabledGlobally, requiresPass: false, remainingCalls: null, orderId: linkRes.rows[0]?.id || null, reason: null };
    }
  }

  // Street cart (thela) vendors: Dialer stays open, restricted strictly (never other carts or stores; customers only with active stop request / reservation)
  if (callerRole === "thela_vendor") {
    if (calleeRole === "thela_vendor") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Street cart-to-cart calling is disabled." };
    }
    if (calleeRole === "store_owner") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Street cart-to-store calling is disabled." };
    }
    if (calleeRole === "local_mobility_provider") {
      return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Street carts can only call customers with an active stop request or reservation (or Aria)." };
    }
    if (calleeRole === "customer") {
      const linkRes = await query(
        `select exists (
            select 1 from thela_stop_requests
             where customer_user_id = $1 and thela_user_id = $2
               and created_at > now() - interval '24 hours'
         ) or exists (
            select 1 from thela_reservations
             where customer_user_id = $1 and thela_user_id = $2
               and (status = 'reserved' or created_at > now() - interval '7 days')
         ) or exists (
            select 1 from thela_followers
             where follower_user_id = $1 and thela_user_id = $2
         ) as linked`,
        [callee.id, caller.id],
      );
      if (!linkRes.rows[0]?.linked) {
        return {
          canCall: false,
          canVideo: false,
          requiresPass: false,
          remainingCalls: 0,
          orderId: null,
          reason: "You can only call customers who requested a stop, reserved an item, or turned on cart notifications.",
        };
      }
      // If caller supplies coordinates and target also has coords, enforce 200m radius
      if (callerCoords && Number.isFinite(Number(callerCoords.lat)) && Number.isFinite(Number(callerCoords.lon))) {
        const targetLoc = await query("select broadcast_lat, broadcast_lon from profiles where id = $1", [callee.id]).catch(() => ({ rows: [] }));
        const cLat = Number(targetLoc.rows[0]?.broadcast_lat);
        const cLon = Number(targetLoc.rows[0]?.broadcast_lon);
        if (Number.isFinite(cLat) && Number.isFinite(cLon)) {
          const dist = haversineMeters(Number(callerCoords.lat), Number(callerCoords.lon), cLat, cLon);
          if (dist > THELA_CALL_RADIUS_METERS) {
            return {
              canCall: false,
              canVideo: false,
              requiresPass: false,
              remainingCalls: 0,
              orderId: null,
              distanceMeters: Math.round(dist),
              reason: `Customer is ${Math.round(dist)}m away (street cart calls work within 200m).`,
            };
          }
        }
      }
      return { canCall: true, canVideo: videoEnabledGlobally, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
    }
  }

  // Disable store-to-store and thela-to-thela calling completely
  if (callerRole === "store_owner" && calleeRole === "store_owner") {
    return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Store-to-store calling is disabled." };
  }
  if (callerRole === "thela_vendor" && calleeRole === "thela_vendor") {
    return { canCall: false, canVideo: false, requiresPass: false, remainingCalls: 0, orderId: null, reason: "Street cart-to-cart calling is disabled." };
  }

  if (requestedType === "video" && !canVideo) {
    return {
      canCall: false,
      canVideo: false,
      requiresPass: false,
      remainingCalls: 0,
      orderId: null,
      reason: "Video calling is only available with live Street Carts (Thelas) and Delivery Partners.",
    };
  }

  if (isAdmin) {
    return { canCall: true, canVideo: true, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
  }

  if (callerRole === "local_mobility_provider" && calleeRole === "store_owner") {
    const linked = await query(
      `select o.id from orders o join stores s on s.id=o.store_id
       join delivery_partners dp on dp.id=o.delivery_partner_id
       where dp.user_id=$1 and s.owner_user_id=$2 and ($3::uuid is null or s.id=$3)
         and dp.status='approved' and o.deleted_at is null and s.deleted_at is null
         and o.fulfillment_type='store_delivery' and o.payment_status='paid'
         and o.status in ('ready_for_pickup','store_handoff','out_for_delivery')
         and (dp.store_id is null or dp.store_id=o.store_id)
         and not exists(select 1 from blocklist_entries b where b.entity_type='DELIVERY_PARTNER' and b.entity_id=dp.id and b.is_active=true)
       order by o.created_at desc limit 1`, [caller.id, callee.id, storeId],
    );
    return { canCall: Boolean(linked.rows[0]), canVideo: false, requiresPass: false, remainingCalls: null,
      orderId: linked.rows[0]?.id || null, reason: linked.rows[0] ? null : "You can only call a store for a delivery assigned to you." };
  }

  // Customer/store calls require an active, paid order at this store.
  const isCustomerStore = (callerRole === "customer" && calleeRole === "store_owner")
    || (callerRole === "store_owner" && calleeRole === "customer");
  if (isCustomerStore) {
    const customerId = callerRole === "customer" ? caller.id : callee.id;
    const storeOwnerId = callerRole === "store_owner" ? caller.id : callee.id;
    const linkedOrder = await findEligibleStoreOrder(query, { customerId, storeOwnerId, storeId });
    if (!linkedOrder) {
      return {
        canCall: false,
        canVideo: false,
        requiresPass: false,
        remainingCalls: 0,
        orderId: null,
        reason: ORDER_REQUIRED_MSG,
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

  // Customer <-> Street Cart (Thela): requires <= 200m live radius OR active stop request / reservation
  const isCustomerThela = (callerRole === "customer" && calleeRole === "thela_vendor")
    || (callerRole === "thela_vendor" && calleeRole === "customer");
  if (isCustomerThela) {
    const customerId = callerRole === "customer" ? caller.id : callee.id;
    const thelaId = callerRole === "thela_vendor" ? caller.id : callee.id;
    const cLat = callerRole === "customer" ? Number(callerCoords?.lat) : null;
    const cLon = callerRole === "customer" ? Number(callerCoords?.lon) : null;
    const hasCallerCoords = Number.isFinite(cLat) && Number.isFinite(cLon);

    const thelaLocRes = await query(
      "select broadcast_lat, broadcast_lon, is_broadcasting from profiles where id = $1",
      [thelaId],
    );
    const tLat = thelaLocRes.rows[0]?.broadcast_lat != null ? Number(thelaLocRes.rows[0].broadcast_lat) : null;
    const tLon = thelaLocRes.rows[0]?.broadcast_lon != null ? Number(thelaLocRes.rows[0].broadcast_lon) : null;
    const hasThelaCoords = Number.isFinite(tLat) && Number.isFinite(tLon);

    if (callerRole === "customer" && hasCallerCoords && hasThelaCoords) {
      const dist = haversineMeters(cLat, cLon, tLat, tLon);
      if (dist > THELA_CALL_RADIUS_METERS) {
        return {
          canCall: false,
          canVideo: false,
          requiresPass: false,
          remainingCalls: 0,
          orderId: null,
          distanceMeters: Math.round(dist),
          reason: `This street cart is ${Math.round(dist)}m away. Calling unlocks within 200m (or ask Aria / send a Stop Request).`,
        };
      }
      return { canCall: true, canVideo: true, requiresPass: false, remainingCalls: null, orderId: null, distanceMeters: Math.round(dist), reason: null };
    }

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
        reason: "Move within 200m of this street cart (or send a Stop Request / Reservation) to unlock voice & video calling.",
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

  // Same-role calls: only customers (with specified reason) & delivery partners / admin allowed
  if (callerRole === calleeRole) {
    if (callerRole !== "customer" && callerRole !== "local_mobility_provider") {
      return {
        canCall: false,
        canVideo: false,
        requiresPass: false,
        remainingCalls: 0,
        orderId: null,
        reason: "Calling between store or street cart accounts is disabled.",
      };
    }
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
    return { canCall: true, canVideo, requiresPass: false, remainingCalls: remaining, orderId: null, requiresReason: callerRole === "customer", reason: null };
  }

  // Store <-> Delivery Partner (same active order assignment)
  return { canCall: true, canVideo, requiresPass: false, remainingCalls: null, orderId: null, reason: null };
}

// Fast check controlling whether the floating Dialer button appears for this user
router.get("/access", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const role = req.auth.profile.default_role;
  if (role === "admin") {
    return res.json({ success: true, data: { showDialer: true, role, reason: "admin" } });
  }
  if (role === "store_owner") {
    return res.json({ success: true, data: { showDialer: true, role, reason: "delivery_only" } });
  }
  if (role === "thela_vendor") {
    return res.json({ success: true, data: { showDialer: true, role, reason: "restricted" } });
  }
  if (role === "local_mobility_provider") {
    const r = await query(
      `select exists (
          select 1 from orders o
          join delivery_partners dp on dp.id = o.delivery_partner_id
          where dp.user_id = $1 and o.deleted_at is null and o.status <> 'cancelled'
            and (o.status in ('accepted','preparing','ready_for_pickup','store_handoff','out_for_delivery')
              or coalesce(o.delivered_at, o.updated_at) > now() - interval '24 hours')
       ) as ok`,
      [userId],
    );
    return res.json({ success: true, data: { showDialer: Boolean(r.rows[0]?.ok), role, hasActiveDelivery: Boolean(r.rows[0]?.ok) } });
  }
  // Customer: show Dialer ONLY after placing a real (paid/confirmed/active) order, stop request, or reservation
  const ok = await hasAnyEligibleOrderForCustomer(query, userId);
  res.json({ success: true, data: { showDialer: ok, role, hasActiveOrder: ok } });
}));

// Authenticated directory:
// - Customers/Admin: eligible ordered stores (no raw store numbers) + live street carts
// - Store Owners: ONLY their Delivery Partners (never customers or other stores)
router.get("/directory", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const role = req.auth.profile.default_role;
  const items = [];

  if (role === "store_owner") {
    const dpRes = await query(
      `select distinct on (p.id)
              p.id,
              coalesce(nullif(dp.full_name, ''), nullif(p.full_name, ''), 'Delivery Partner') as name,
              coalesce(dp.vehicle_type, 'Delivery Partner') as area,
              p.call_number
         from delivery_partners dp
         join profiles p on p.id = dp.user_id
         left join stores s on s.id = dp.store_id
         left join orders o on o.delivery_partner_id = dp.id and o.deleted_at is null and o.status <> 'cancelled'
         left join stores os on os.id = o.store_id
        where p.deleted_at is null
          and p.call_number is not null
          and (
            (s.owner_user_id = $1 and dp.status = 'approved')
            or (os.owner_user_id = $1 and (
              o.status in ('pending','confirmed','accepted','preparing','ready_for_pickup','store_handoff','out_for_delivery')
              or coalesce(o.delivered_at, o.updated_at) > now() - interval '24 hours'
            ))
          )
        order by p.id, o.created_at desc nulls last
        limit 40`,
      [userId],
    );
    for (const row of dpRes.rows) {
      items.push({
        id: row.id,
        storeId: null,
        name: row.name,
        area: row.area || "Delivery Partner",
        isThela: false,
        isDelivery: true,
        canCall: true,
        callNumber: row.call_number,
        formatted: formatCallNumber(row.call_number),
      });
    }
    return res.json({ success: true, data: { items } });
  }

  if (role === "customer" || role === "admin") {
    const storeSql = role === "admin"
      ? `select s.id, s.business_name as name, coalesce(s.locality_name, s.city, '') as area, null::uuid as order_id
           from stores s
          where s.deleted_at is null and coalesce(s.vendor_type, 'SHOP') <> 'THELA'
          order by s.business_name asc
          limit 50`
      : `select distinct on (s.id)
                s.id,
                s.business_name as name,
                coalesce(s.locality_name, s.city, '') as area,
                o.id as order_id
           from orders o
           join stores s on s.id = o.store_id
          where o.user_id = $1
            and o.deleted_at is null
            and s.deleted_at is null
            and ${STORE_CONTACT_ORDER_SQL}
          order by s.id, o.created_at desc
          limit 40`;
    const storeRes = await query(storeSql, role === "admin" ? [] : [userId]);
    for (const row of storeRes.rows) {
      items.push({
        id: row.id,
        storeId: row.id,
        orderId: row.order_id,
        name: row.name || "Store",
        area: row.area || "",
        isThela: false,
        canCall: true,
        callNumber: null,
        formatted: null,
      });
    }

    const thelaRes = await query(
      `select p.id, coalesce(nullif(p.full_name, ''), 'Street Cart') as name,
              coalesce(p.thela_area, p.thela_address, '') as area,
              p.call_number
         from profiles p
        where p.default_role = 'thela_vendor'
          and p.deleted_at is null
          and p.call_number is not null
          and coalesce(p.is_broadcasting, false) = true
        order by p.broadcast_at desc nulls last
        limit 30`,
    );
    for (const row of thelaRes.rows) {
      items.push({
        id: row.id,
        storeId: null,
        name: row.name,
        area: row.area,
        isThela: true,
        canCall: true,
        callNumber: row.call_number,
        formatted: formatCallNumber(row.call_number),
      });
    }
  }

  res.json({ success: true, data: { items } });
}));

// Check whether the signed-in user has unlocked calling & chat with a specific store
router.get("/store-eligibility/:storeId", asyncHandler(async (req, res) => {
  const { storeId } = req.params;
  if (!UUID_RE.test(storeId)) throw new AppError("Invalid store ID.", 400, "INVALID_STORE_ID");
  const storeRes = await query(
    "select id, owner_user_id, business_name from stores where id = $1 and deleted_at is null",
    [storeId],
  );
  const store = storeRes.rows[0];
  if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  if (req.auth.profile.default_role === "admin") {
    return res.json({ success: true, data: { canCall: true, canChat: true, orderId: null, storeName: store.business_name, remainingCalls: null, reason: null } });
  }
  const linkedOrder = await findEligibleStoreOrder(query, { customerId: req.auth.profile.id, storeId: store.id });
  if (!linkedOrder) {
    return res.json({
      success: true,
      data: {
        canCall: false,
        canChat: false,
        orderId: null,
        storeName: store.business_name,
        remainingCalls: 0,
        reason: ORDER_REQUIRED_MSG,
      },
    });
  }
  const countRes = await query(
    "select count(*)::int as cnt from voice_calls where order_id = $1 and created_at > now() - interval '24 hours'",
    [linkedOrder.id],
  );
  const remaining = Math.max(0, ORDER_CALL_24H_LIMIT - Number(countRes.rows[0]?.cnt || 0));
  res.json({
    success: true,
    data: {
      canCall: remaining > 0,
      canChat: true,
      orderId: linkedOrder.id,
      orderStatus: linkedOrder.status,
      storeName: store.business_name,
      remainingCalls: remaining,
      reason: remaining > 0 ? null : `Daily limit of ${ORDER_CALL_24H_LIMIT} calls reached for this order. Try again later or ask Aria.`,
    },
  });
}));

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
        where (c.caller_user_id = $1 or c.callee_user_id = $1)
          and (
            ($2 = 'thela_vendor' and (
              (case when c.caller_user_id = $1 then callee.default_role else caller.default_role end) = $2
              or c.callee_user_id = $1
            ))
            or (
              $2 <> 'thela_vendor'
              and (case when c.caller_user_id = $1 then callee.default_role else caller.default_role end) = $2
            )
            or $2 = 'admin'
          )
        order by c.created_at desc
        limit 25`,
      [userId, myRole],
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
      history: historyRows.map((row) => {
        const isSameRole = row.peer_role === myRole || myRole === "admin";
        return {
          ...row,
          // For thelas viewing cross-role incoming calls: show WHO called, NEVER their number or call-back option
          peer_call_number: isSameRole ? row.peer_call_number : null,
          peer_formatted: isSameRole ? formatCallNumber(row.peer_call_number) : null,
          peer_role_label: roleLabel(row.peer_role),
          canCallBack: isSameRole,
        };
      }),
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
    callerCoords: req.query?.lat != null && req.query?.lon != null
      ? { lat: Number(req.query.lat), lon: Number(req.query.lon) }
      : null,
  });
  const hidePeerNumber = peer.default_role === "store_owner" && req.auth.profile.default_role !== "admin";
  res.json({
    success: true,
    data: {
      isAria: false,
      id: peer.id,
      name: peer.name,
      role: peer.default_role,
      roleLabel: roleLabel(peer.default_role),
      callNumber: hidePeerNumber ? null : peer.call_number,
      formatted: hidePeerNumber ? "Verified Store" : formatCallNumber(peer.call_number),
      ...eligibility,
    },
  });
}));

router.post("/dial", asyncHandler(async (req, res) => {
  const callerId = req.auth.profile.id;
  const storeId = String(req.body?.storeId || "").trim();
  const digits = normalizeCallNumber(req.body?.toNumber);
  const callType = req.body?.callType === "video" ? "video" : "audio";
  const offer = req.body?.offer && typeof req.body.offer === "object" ? req.body.offer : null;

  if (!storeId && digits.length !== 8) {
    throw new AppError("Enter a valid 8-digit BlipOut number.", 400, "INVALID_CALL_NUMBER");
  }
  if (!storeId && digits === ARIA_CALL_NUMBER) {
    return res.json({ success: true, data: { isAria: true } });
  }
  if (!offer?.sdp) {
    throw new AppError("Call offer is missing. Please retry.", 400, "CALL_OFFER_REQUIRED");
  }

  let callee;
  if (storeId) {
    if (!UUID_RE.test(storeId)) throw new AppError("Invalid store ID.", 400, "INVALID_STORE_ID");
    const storeCalleeRes = await query(
      `select p.id, coalesce(nullif(s.business_name, ''), nullif(p.full_name, ''), 'Store') as name,
              p.default_role, p.call_number
         from stores s
         join profiles p on p.id = s.owner_user_id
        where s.id = $1
          and s.deleted_at is null
          and p.deleted_at is null
          and coalesce(p.is_active, true) = true
        limit 1`,
      [storeId],
    );
    callee = storeCalleeRes.rows[0];
    if (!callee) {
      throw new AppError("Store is not available for calling.", 404, "STORE_NOT_FOUND");
    }
  } else {
    const calleeRes = await query(
      `select id, coalesce(nullif(full_name, ''), 'BlipOut User') as name, default_role, call_number
         from profiles
        where call_number = $1
          and deleted_at is null
          and coalesce(is_active, true) = true
        limit 1`,
      [digits],
    );
    callee = calleeRes.rows[0];
  }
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
    storeId: storeId || null,
    requestedType: callType,
    callerCoords: req.body?.lat != null && req.body?.lon != null
      ? { lat: Number(req.body.lat), lon: Number(req.body.lon) }
      : null,
  });
  if (!eligibility.canCall) {
    throw new AppError(eligibility.reason || "This call is not allowed right now.", 403, eligibility.requiresPass ? "CALL_PASS_REQUIRED" : "CALL_NOT_ALLOWED");
  }

  // Customer-to-customer calls strictly require a specified valid reason
  let finalModNote = modCheck.note;
  if (req.auth.profile.default_role === "customer" && callee.default_role === "customer") {
    const reasonCode = String(req.body?.reasonCode || "").trim();
    const reasonLabel = ALLOWED_USER_CALL_REASONS.get(reasonCode);
    if (!reasonLabel) {
      throw new AppError("Select a specified reason before calling another customer.", 400, "CALL_REASON_REQUIRED");
    }
    finalModNote = `Reason: ${reasonLabel}`;
  }

  const callerCallNumber = await ensureUserCallNumber(callerId);
  const callRes = await query(
    `insert into voice_calls (caller_user_id, callee_user_id, call_type, status, order_id, ai_approved, moderation_status, moderation_note)
     values ($1, $2, $3, 'ringing', $4, true, $5, $6)
     returning *`,
    [callerId, callee.id, callType, eligibility.orderId, modCheck.status, finalModNote],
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

  const hidePeerNumber = callee.default_role === "store_owner" && req.auth.profile.default_role !== "admin";
  res.status(201).json({
    success: true,
    data: {
      call: {
        ...call,
        peer_id: callee.id,
        peer_name: callee.name,
        peer_role: callee.default_role,
        peer_role_label: roleLabel(callee.default_role),
        peer_call_number: hidePeerNumber ? null : callee.call_number,
        peer_formatted: hidePeerNumber ? "Verified Store" : formatCallNumber(callee.call_number),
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
    void rotateUserNumberIfIdle(call.caller_user_id);
    void rotateUserNumberIfIdle(call.callee_user_id);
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
    void rotateUserNumberIfIdle(call.caller_user_id);
    void rotateUserNumberIfIdle(call.callee_user_id);
  }

  res.status(201).json({ success: true, data: inserted[0] });
}));

// Fast non-blocking in-call moderation strike logger (regex first = ₹0)
router.post("/:callId/moderate", asyncHandler(async (req, res) => {
  const { callId } = req.params;
  if (!UUID_RE.test(callId)) throw new AppError("Invalid call ID.", 400, "INVALID_CALL_ID");
  const userId = req.auth.profile.id;
  const snippet = String(req.body?.snippet || "").slice(0, 400);
  const callRes = await query("select id, caller_user_id, callee_user_id from voice_calls where id = $1", [callId]);
  const call = callRes.rows[0];
  if (!call) throw new AppError("Call not found.", 404, "CALL_NOT_FOUND");
  if (String(call.caller_user_id) !== String(userId) && String(call.callee_user_id) !== String(userId)) {
    throw new AppError("Forbidden.", 403, "CALL_FORBIDDEN");
  }
  const check = moderateCallReason(snippet);
  if (check.status === "blocked") {
    await query(
      "update voice_calls set moderation_status = 'warned', moderation_note = $2, updated_at = now() where id = $1",
      [callId, check.note],
    );
    alertTelegramModeration({
      surface: "voice_call",
      actorName: req.auth.profile.full_name,
      role: req.auth.profile.default_role,
      snippet,
    });
    return res.json({ success: true, data: { flagged: true, warning: check.note } });
  }
  res.json({ success: true, data: { flagged: false, warning: null } });
}));

// Authenticated photo upload for Store & Street Cart chats (JPEG/PNG/WebP, max 5 MB)
router.post("/chat-photo", chatPhotoUpload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file?.filename) {
    throw new AppError("Please select a JPEG, PNG, or WebP photo.", 400, "PHOTO_REQUIRED");
  }
  res.status(201).json({
    success: true,
    data: {
      url: `/uploads/chat-photos/${req.file.filename}`,
      filename: req.file.filename,
    },
  });
}));

// Aria Moderated Store Relay Q&A for eligible orders, translated in 7 languages.
router.post("/inquiries", asyncHandler(async (req, res) => {
  const customerId = req.auth.profile.id;
  const storeId = String(req.body?.storeId || "").trim();
  const question = String(req.body?.question || "").trim();
  const lang = ["en", "te", "hi", "ur", "kn", "ml", "ta"].includes(req.body?.lang) ? req.body.lang : "en";
  if (!UUID_RE.test(storeId)) throw new AppError("Invalid store.", 400, "INVALID_STORE");
  if (question.length < 3 || question.length > 500) {
    throw new AppError("Write a short question (3–500 characters).", 400, "INVALID_QUESTION");
  }
  const check = moderateCallReason(question);
  if (check.status === "blocked") {
    throw new AppError(check.note, 400, "INQUIRY_MODERATION_BLOCKED");
  }
  const storeRes = await query("select id, business_name, owner_user_id from stores where id = $1 and deleted_at is null", [storeId]);
  const store = storeRes.rows[0];
  if (!store?.owner_user_id) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  if (req.auth.profile.default_role !== "admin") {
    if (req.auth.profile.default_role !== "customer") throw new AppError("Only customers can contact stores.", 403, "STORE_FORBIDDEN");
    await assertStoreContactOrder(query, { customerId, storeId: store.id });
  }
  const translated = lang === "en" ? question : await translateViaOpenAi(question, "en");
  const { rows } = await query(
    `insert into ai_store_inquiries (customer_user_id, store_id, store_owner_user_id, customer_lang, question_text, question_translated)
     values ($1, $2, $3, $4, $5, $6)
     returning *`,
    [customerId, store.id, store.owner_user_id, lang, question, translated],
  );
  void sendNotification("VENDOR", store.owner_user_id, {
    title: `Aria Relay question for ${store.business_name}`,
    body: translated,
    type: "store_inquiry",
    data: { event: "aria_inquiry", inquiryId: rows[0].id, storeId: store.id },
  }).catch(() => null);
  res.status(201).json({ success: true, data: rows[0] });
}));

router.get("/inquiries/mine", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select i.*, s.business_name as store_name
       from ai_store_inquiries i
       join stores s on s.id = i.store_id
      where i.customer_user_id = $1
      order by i.created_at desc
      limit 30`,
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.get("/inquiries/store", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select i.id, i.store_id, i.customer_lang, i.question_text, i.question_translated,
            i.reply_text, i.reply_translated, i.status, i.answered_at, i.created_at,
            s.business_name as store_name
       from ai_store_inquiries i
       join stores s on s.id = i.store_id
      where i.store_owner_user_id = $1
      order by case when i.status = 'open' then 0 else 1 end, i.created_at desc
      limit 40`,
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.post("/inquiries/:id/reply", asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) throw new AppError("Invalid inquiry ID.", 400, "INVALID_INQUIRY");
  const reply = String(req.body?.reply || "").trim();
  if (reply.length < 2 || reply.length > 500) {
    throw new AppError("Write a short reply (2–500 characters).", 400, "INVALID_REPLY");
  }
  const check = moderateCallReason(reply);
  if (check.status === "blocked") {
    throw new AppError(check.note, 400, "REPLY_MODERATION_BLOCKED");
  }
  const existing = await query("select * from ai_store_inquiries where id = $1 and store_owner_user_id = $2", [id, req.auth.profile.id]);
  const row = existing.rows[0];
  if (!row) throw new AppError("Inquiry not found.", 404, "INQUIRY_NOT_FOUND");
  await assertStoreContactOrder(query, { customerId: row.customer_user_id, storeId: row.store_id });
  const translated = row.customer_lang === "en" ? reply : await translateViaOpenAi(reply, row.customer_lang);
  const { rows: updated } = await query(
    `update ai_store_inquiries
        set reply_text = $2,
            reply_translated = $3,
            status = 'answered',
            answered_at = now(),
            updated_at = now()
      where id = $1
      returning *`,
    [id, reply, translated],
  );
  void sendNotification("USER", row.customer_user_id, {
    title: "Aria got an answer from the store!",
    body: translated,
    type: "ai",
    data: { event: "aria_inquiry_reply", inquiryId: id, storeId: row.store_id },
  }).catch(() => null);
  res.json({ success: true, data: updated[0] });
}));

// Admin Calls, Safety & Call Pass stats
router.get("/admin/stats", asyncHandler(async (req, res) => {
  if (req.auth.profile.default_role !== "admin") {
    throw new AppError("Admin access required.", 403, "ADMIN_ONLY");
  }
  const [callsAgg, passesAgg, rotatedAgg, inqAgg, storeRatios] = await Promise.all([
    query(`select
      count(*)::int as total_calls,
      count(*) filter (where created_at >= date_trunc('day', now()))::int as calls_today,
      count(*) filter (where call_type = 'video')::int as video_calls,
      count(*) filter (where moderation_status in ('warned', 'blocked'))::int as flagged_calls
      from voice_calls`),
    query(`select
      coalesce(sum(amount_paise), 0)::bigint as revenue_paise,
      count(*)::int as purchases
      from call_pass_purchases`),
    query("select count(*)::int as cnt from call_number_history"),
    query(`select
      count(*)::int as total,
      count(*) filter (where status = 'open')::int as open_cnt
      from ai_store_inquiries`),
    query(`select
      s.id as store_id,
      s.business_name,
      (select count(*)::int from voice_calls vc where (vc.callee_user_id = s.owner_user_id or vc.caller_user_id = s.owner_user_id) and vc.created_at > now() - interval '30 days') as calls_30d,
      (select count(*)::int from orders o where o.store_id = s.id and o.deleted_at is null and o.created_at > now() - interval '30 days') as orders_30d
      from stores s
      where s.deleted_at is null
      order by calls_30d desc, orders_30d desc
      limit 10`),
  ]);
  const activePassRes = await query("select count(*)::int as cnt from profiles where call_pass_expires_at > now()");
  const c = callsAgg.rows[0] || {};
  const p = passesAgg.rows[0] || {};
  res.json({
    success: true,
    data: {
      totalCalls: c.total_calls || 0,
      callsToday: c.calls_today || 0,
      videoCalls: c.video_calls || 0,
      flaggedCalls: c.flagged_calls || 0,
      callPassRevenueRupees: Number(p.revenue_paise || 0) / 100,
      callPassPurchases: p.purchases || 0,
      activeCallPasses: activePassRes.rows[0]?.cnt || 0,
      rotatedNumbersCount: rotatedAgg.rows[0]?.cnt || 0,
      inquiriesTotal: inqAgg.rows[0]?.total || 0,
      inquiriesOpen: inqAgg.rows[0]?.open_cnt || 0,
      storeRatios: storeRatios.rows,
    },
  });
}));

export default router;
