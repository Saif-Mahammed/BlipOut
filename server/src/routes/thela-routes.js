import crypto from "crypto";
import express, { Router } from "express";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { requireRole } from "../middleware/require-role.js";
import { notifyNearbyThela, notifyThelaStop, sendNotification } from "../services/notification-service.js";
import { alertTelegramModeration, moderateMessageText } from "../services/moderation-service.js";
import { debitWallet } from "../services/wallet-service.js";
import {
  assertRazorpayConfigured,
  createRazorpayOrder,
  fetchPaidRazorpayOrder,
  verifyRazorpaySignature,
} from "../services/razorpay-service.js";
import { env } from "../config/env.js";
import { ROLES, WALLET_TRANSACTION_TYPE } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { expireThelaReservations } from "../services/thela-inventory-service.js";

const router = Router();
router.use(express.json({ limit: "3mb" }));
const THELA_RESERVATION_FEE_PAISE = 100; // ₹1 per item BlipOut platform fee
const THELA_RESERVATION_FEE_RUPEES = 1;
const THELA_DAILY_PASS_PAISE = 500; // ₹5 per 24h Go-Live pass
const THELA_DAILY_PASS_RUPEES = 5;

const validCoordinate = (value, min, max) => value !== null && value !== ""
  && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;

function generate4DigitOtp() {
  return String(crypto.randomInt(1000, 10000));
}

function distanceMetersBetween(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function serializeThelaItem(row) {
  return {
    id: row.id,
    thelaUserId: row.thela_user_id,
    name: row.name,
    description: row.description || "",
    category: row.category || "Vegetables",
    pricePaise: Number(row.price_paise || 0),
    priceRupees: Number((Number(row.price_paise || 0) / 100).toFixed(2)),
    unit: row.unit || "kg",
    stockQty: Number(row.stock_qty || 0),
    imageUrl: row.image_url || null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.get("/status", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select (is_broadcasting and broadcast_at > now() - interval '12 hours') as is_broadcasting,
            broadcast_lat, broadcast_lon, broadcast_at, broadcast_started_at,
            thela_area, thela_address,
            thela_live_pass_expires_at,
            coalesce(thela_specials, '[]'::jsonb) as thela_specials,
            thela_specials_updated_at
       from profiles where id=$1 and default_role=$2 and deleted_at is null`,
    [req.auth.profile.id, ROLES.THELA_VENDOR],
  );
  if (!rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
  const status = rows[0];
  const livePassExpiresAt = status.thela_live_pass_expires_at || null;
  const hasActiveLivePass = Boolean(livePassExpiresAt && new Date(livePassExpiresAt).getTime() > Date.now());
  res.json({
    success: true,
    data: {
      isBroadcasting: status.is_broadcasting,
      lat: status.broadcast_lat == null ? null : Number(status.broadcast_lat),
      lng: status.broadcast_lon == null ? null : Number(status.broadcast_lon),
      locationUpdatedAt: status.broadcast_at,
      broadcastStartedAt: status.broadcast_started_at,
      area: status.thela_area || "",
      address: status.thela_address || "",
      livePassExpiresAt,
      hasActiveLivePass,
      dailyPassRupees: THELA_DAILY_PASS_RUPEES,
      specials: Array.isArray(status.thela_specials) ? status.thela_specials : [],
      specialsUpdatedAt: status.thela_specials_updated_at || null,
    },
  });
}));

router.post("/live-pass/razorpay-order", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  assertRazorpayConfigured();
  const order = await createRazorpayOrder({
    amount: THELA_DAILY_PASS_PAISE,
    currency: "INR",
    receipt: `tpass_${Date.now()}`,
    notes: {
      purpose: "thela_daily_pass",
      thelaUserId: req.auth.profile.id,
    },
  });
  res.status(201).json({
    success: true,
    data: {
      razorpayOrderId: order.id,
      amountPaise: THELA_DAILY_PASS_PAISE,
      amountRupees: THELA_DAILY_PASS_RUPEES,
      keyId: env.razorpayKeyId,
    },
  });
}));

router.post("/live-pass", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const paymentMethod = req.body?.paymentMethod === "wallet" ? "wallet" : "razorpay";
  let gatewayOrderId = null;
  let gatewayPaymentId = null;

  if (paymentMethod === "razorpay") {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body || {};
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new AppError("Razorpay payment verification fields are required.", 400, "PAYMENT_VERIFICATION_REQUIRED");
    }
    verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature });
    const paidOrder = await fetchPaidRazorpayOrder(razorpayOrderId);
    if (!paidOrder || Number(paidOrder.amount) < THELA_DAILY_PASS_PAISE) {
      throw new AppError("Razorpay payment is not settled for the ₹5 daily pass.", 402, "PAYMENT_NOT_CAPTURED");
    }
    if (String(paidOrder.notes?.purpose || "") !== "thela_daily_pass") {
      throw new AppError("Razorpay order is not valid for a Thela daily pass.", 400, "PAYMENT_PURPOSE_MISMATCH");
    }
    if (String(paidOrder.notes?.thelaUserId || "") !== String(req.auth.profile.id)) {
      throw new AppError("Razorpay order belongs to a different account.", 403, "PAYMENT_OWNER_MISMATCH");
    }
    gatewayOrderId = razorpayOrderId;
    gatewayPaymentId = razorpayPaymentId;
  }

  const result = await withTransaction(async (client) => {
    if (gatewayOrderId || gatewayPaymentId) {
      const existingPass = await client.query(
        `select id, expires_at from thela_daily_passes
          where gateway_order_id = $1 or gateway_payment_id = $2
          limit 1`,
        [gatewayOrderId, gatewayPaymentId],
      );
      if (existingPass.rowCount) {
        return {
          passId: existingPass.rows[0].id,
          amountRupees: THELA_DAILY_PASS_RUPEES,
          livePassExpiresAt: existingPass.rows[0].expires_at,
          hasActiveLivePass: new Date(existingPass.rows[0].expires_at).getTime() > Date.now(),
        };
      }
    }
    const passId = crypto.randomUUID();
    if (paymentMethod === "wallet") {
      await debitWallet(client, {
        userId: req.auth.profile.id,
        amount: THELA_DAILY_PASS_RUPEES,
        transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
        referenceType: "thela_daily_pass",
        referenceId: passId,
        note: "BlipOut Thela 24-hour Go-Live pass (₹5)",
      });
    }

    const updated = await client.query(
      `update profiles
          set thela_live_pass_expires_at = greatest(coalesce(thela_live_pass_expires_at, now()), now()) + interval '24 hours',
              updated_at = now()
        where id = $1 and default_role = $2 and deleted_at is null
        returning thela_live_pass_expires_at`,
      [req.auth.profile.id, ROLES.THELA_VENDOR],
    );
    if (!updated.rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
    const expiresAt = updated.rows[0].thela_live_pass_expires_at;

    await client.query(
      `insert into thela_daily_passes (
         id, thela_user_id, amount_paise, payment_method, gateway_order_id, gateway_payment_id, expires_at
       )
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [passId, req.auth.profile.id, THELA_DAILY_PASS_PAISE, paymentMethod, gatewayOrderId, gatewayPaymentId, expiresAt],
    );

    return {
      passId,
      amountRupees: THELA_DAILY_PASS_RUPEES,
      livePassExpiresAt: expiresAt,
      hasActiveLivePass: true,
    };
  });

  res.status(201).json({ success: true, data: result });
}));

router.patch("/specials", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const rawList = Array.isArray(req.body?.specials) ? req.body.specials : [];
  const specials = rawList
    .slice(0, 12)
    .map((entry) => ({
      name: String(entry?.name || "").trim().slice(0, 80),
      price: entry?.price != null && entry.price !== "" && Number.isFinite(Number(entry.price))
        ? Math.max(0, Number(entry.price))
        : null,
      note: String(entry?.note || "").trim().slice(0, 120),
    }))
    .filter((entry) => entry.name.length >= 2);

  const { rows } = await query(
    `update profiles
        set thela_specials = $2::jsonb,
            thela_specials_updated_at = now(),
            updated_at = now()
      where id = $1 and default_role = $3 and deleted_at is null
      returning thela_specials, thela_specials_updated_at`,
    [req.auth.profile.id, JSON.stringify(specials), ROLES.THELA_VENDOR],
  );
  if (!rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
  res.json({
    success: true,
    data: {
      specials: rows[0].thela_specials || [],
      specialsUpdatedAt: rows[0].thela_specials_updated_at,
    },
  });
}));

router.patch("/broadcast", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { isBroadcasting, lat, lng, area, address } = req.body || {};
  if (typeof isBroadcasting !== "boolean") {
    throw new AppError("isBroadcasting must be true or false.", 400, "THELA_BROADCAST_STATE_REQUIRED");
  }

  const cleanArea = area !== undefined ? String(area || "").trim().slice(0, 120) : undefined;
  const cleanAddress = address !== undefined ? String(address || "").trim().slice(0, 240) : undefined;

  if (!isBroadcasting) {
    const { rows } = await query(
      `update profiles
          set is_broadcasting=false,
              broadcast_started_at=null,
              thela_area=coalesce($3, thela_area),
              thela_address=coalesce($4, thela_address),
              updated_at=now()
        where id=$1 and default_role=$2 and deleted_at is null
        returning id, thela_area, thela_address`,
      [req.auth.profile.id, ROLES.THELA_VENDOR, cleanArea ?? null, cleanAddress ?? null],
    );
    if (!rows[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
    return res.json({
      success: true,
      data: {
        isBroadcasting: false,
        area: rows[0].thela_area || "",
        address: rows[0].thela_address || "",
      },
    });
  }

  const hasCoords = validCoordinate(lat, -90, 90) && validCoordinate(lng, -180, 180);
  if (!hasCoords && !cleanArea && !cleanAddress) {
    throw new AppError("Share GPS coordinates or enter your street/area to go live.", 400, "THELA_LOCATION_INVALID");
  }

  const { rows: current } = await query(
    "select (is_broadcasting and broadcast_at > now() - interval '12 hours') as is_broadcasting, broadcast_lat, broadcast_lon, thela_live_pass_expires_at, coalesce(thela_route, '[]'::jsonb) as thela_route from profiles where id=$1 and default_role=$2 and deleted_at is null",
    [req.auth.profile.id, ROLES.THELA_VENDOR],
  );
  if (!current[0]) throw new AppError("Thela profile not found.", 404, "THELA_PROFILE_NOT_FOUND");
  const passExp = current[0].thela_live_pass_expires_at;
  if (!passExp || new Date(passExp).getTime() <= Date.now()) {
    throw new AppError("Pay the ₹5 daily pass to go live for 24 hours.", 402, "THELA_LIVE_PASS_REQUIRED");
  }

  const nextLat = hasCoords ? Number(lat) : (current[0].broadcast_lat != null ? Number(current[0].broadcast_lat) : null);
  const nextLng = hasCoords ? Number(lng) : (current[0].broadcast_lon != null ? Number(current[0].broadcast_lon) : null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const existingRoute = Array.isArray(current[0].thela_route)
    ? current[0].thela_route.filter((pt) => String(pt?.at || "").slice(0, 10) === todayStr)
    : [];
  let nextRoute = existingRoute;
  if (nextLat != null && nextLng != null) {
    const lastPt = existingRoute[existingRoute.length - 1];
    const movedEnough = !lastPt
      || distanceMetersBetween(Number(lastPt.lat), Number(lastPt.lng), nextLat, nextLng) >= 15;
    if (movedEnough) {
      nextRoute = [...existingRoute, { lat: nextLat, lng: nextLng, at: new Date().toISOString() }].slice(-60);
    }
  }

  const { rows } = await query(
    `update profiles
       set is_broadcasting=true,
           broadcast_lat=$3,
           broadcast_lon=$4,
           broadcast_at=now(),
           broadcast_started_at=case
             when is_broadcasting and broadcast_at > now() - interval '12 hours' then coalesce(broadcast_started_at, now())
             else now()
           end,
           last_latitude=coalesce($3, last_latitude),
           last_longitude=coalesce($4, last_longitude),
           last_location_at=case when $3 is not null then now() else last_location_at end,
           thela_area=coalesce($5, thela_area),
           thela_address=coalesce($6, thela_address),
           thela_route=$7::jsonb,
           updated_at=now()
     where id=$1 and default_role=$2 and deleted_at is null
     returning is_broadcasting, broadcast_lat, broadcast_lon, broadcast_at, broadcast_started_at, thela_area, thela_address, coalesce(thela_route, '[]'::jsonb) as thela_route`,
    [req.auth.profile.id, ROLES.THELA_VENDOR, nextLat, nextLng, cleanArea ?? null, cleanAddress ?? null, JSON.stringify(nextRoute)],
  );

  if (nextLat != null && nextLng != null) {
    const { rows: followers } = await query(
      `select tf.id,
              tf.follower_user_id,
              coalesce(tf.notify_radius_meters, 200) as notify_radius_meters,
              tf.last_notified_at,
              coalesce(p.last_latitude, ua.latitude) as customer_lat,
              coalesce(p.last_longitude, ua.longitude) as customer_lon
         from thela_followers tf
         join profiles p on p.id = tf.follower_user_id and p.deleted_at is null
         left join lateral (
           select latitude, longitude
             from user_addresses
            where user_id = p.id and deleted_at is null and latitude is not null and longitude is not null
            order by is_default desc, updated_at desc
            limit 1
         ) ua on true
        where tf.thela_user_id = $1
          and (tf.last_notified_at is null or tf.last_notified_at < now() - interval '15 minutes')`,
      [req.auth.profile.id],
    );

    const nearbyFollowerIds = followers
      .filter((row) => {
        const cLat = row.customer_lat != null ? Number(row.customer_lat) : null;
        const cLon = row.customer_lon != null ? Number(row.customer_lon) : null;
        if (!Number.isFinite(cLat) || !Number.isFinite(cLon)) {
          // If follower has no saved coordinates yet, only notify on initial go-live
          return !current[0].is_broadcasting;
        }
        const distMeters = distanceMetersBetween(nextLat, nextLng, cLat, cLon);
        // Strictly enforce <= 200m notification radius for moving street carts
        const maxRadius = Math.min(Number(row.notify_radius_meters || 200), 200);
        return distMeters <= maxRadius;
      })
      .map((row) => row.follower_user_id);

    if (nearbyFollowerIds.length > 0) {
      await query(
        `update thela_followers
            set last_notified_at = now()
          where thela_user_id = $1
            and follower_user_id = any($2::uuid[])`,
        [req.auth.profile.id, nearbyFollowerIds],
      );
      void notifyNearbyThela({
        thelaUserId: req.auth.profile.id,
        thelaName: req.auth.profile.full_name || "A street cart you follow",
        customerIds: nearbyFollowerIds,
      }).catch(() => null);
    }
  } else if (!current[0].is_broadcasting) {
    const { rows: followers } = await query(
      `select follower_user_id from thela_followers
        where thela_user_id=$1
          and (last_notified_at is null or last_notified_at < now() - interval '15 minutes')`,
      [req.auth.profile.id],
    );
    const ids = followers.map((row) => row.follower_user_id);
    if (ids.length > 0) {
      await query(
        `update thela_followers set last_notified_at=now() where thela_user_id=$1 and follower_user_id=any($2::uuid[])`,
        [req.auth.profile.id, ids],
      );
      void notifyNearbyThela({
        thelaUserId: req.auth.profile.id,
        thelaName: req.auth.profile.full_name || "A street cart you follow",
        customerIds: ids,
      }).catch(() => null);
    }
  }

  res.json({
    success: true,
    data: {
      isBroadcasting: rows[0].is_broadcasting,
      lat: rows[0].broadcast_lat == null ? null : Number(rows[0].broadcast_lat),
      lng: rows[0].broadcast_lon == null ? null : Number(rows[0].broadcast_lon),
      locationUpdatedAt: rows[0].broadcast_at,
      broadcastStartedAt: rows[0].broadcast_started_at,
      area: rows[0].thela_area || "",
      address: rows[0].thela_address || "",
    },
  });
}));

// ── Thela Inventory (separate from stores/products) ──────────────────────────
router.get("/items", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const rows = await withTransaction(async (client) => {
    await expireThelaReservations(client, { thelaUserId: req.auth.profile.id });
    const result = await client.query(
      `select * from thela_items
        where thela_user_id=$1 and deleted_at is null
        order by created_at desc`,
      [req.auth.profile.id],
    );
    return result.rows;
  });
  res.json({ success: true, data: rows.map(serializeThelaItem) });
}));

router.post("/items", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 120);
  if (name.length < 2) {
    throw new AppError("Item name must be at least 2 characters.", 400, "THELA_ITEM_NAME_REQUIRED");
  }
  const priceRupees = Number(req.body?.priceRupees ?? req.body?.price ?? 0);
  if (!Number.isFinite(priceRupees) || priceRupees < 0) {
    throw new AppError("Enter a valid item price.", 400, "THELA_ITEM_PRICE_INVALID");
  }
  const pricePaise = Math.round(priceRupees * 100);
  const stockQty = Math.max(0, Math.floor(Number(req.body?.stockQty ?? req.body?.stock_qty ?? 0)));
  const unit = String(req.body?.unit || "kg").trim().slice(0, 32) || "kg";
  const category = String(req.body?.category || "Vegetables").trim().slice(0, 80) || "Vegetables";
  const description = String(req.body?.description || "").trim().slice(0, 400) || null;
  const imageUrl = req.body?.imageUrl ? String(req.body.imageUrl).trim().slice(0, 2000000) : null;

  const { rows } = await query(
    `insert into thela_items (thela_user_id, name, description, category, price_paise, unit, stock_qty, image_url)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning *`,
    [req.auth.profile.id, name, description, category, pricePaise, unit, stockQty, imageUrl],
  );
  await query(
    "update profiles set broadcast_at = now() where id = $1 and is_broadcasting = true",
    [req.auth.profile.id],
  ).catch(() => null);
  res.status(201).json({ success: true, data: serializeThelaItem(rows[0]) });
}));

router.patch("/items/:itemId", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const updates = [];
  const params = [itemId, req.auth.profile.id];
  const pushUpdate = (column, value) => {
    params.push(value);
    updates.push(`${column} = $${params.length}`);
  };

  if (req.body?.name !== undefined) {
    const cleanName = String(req.body.name).trim().slice(0, 120);
    if (cleanName.length < 2) throw new AppError("Item name must be at least 2 characters.", 400, "THELA_ITEM_NAME_REQUIRED");
    pushUpdate("name", cleanName);
  }
  if (req.body?.priceRupees !== undefined || req.body?.price !== undefined) {
    const priceRupees = Number(req.body.priceRupees ?? req.body.price);
    if (!Number.isFinite(priceRupees) || priceRupees < 0) throw new AppError("Invalid item price.", 400, "THELA_ITEM_PRICE_INVALID");
    pushUpdate("price_paise", Math.round(priceRupees * 100));
  }
  if (req.body?.stockQty !== undefined || req.body?.stock_qty !== undefined) {
    const stockQty = Math.max(0, Math.floor(Number(req.body.stockQty ?? req.body.stock_qty)));
    pushUpdate("stock_qty", stockQty);
  }
  if (req.body?.unit !== undefined) pushUpdate("unit", String(req.body.unit).trim().slice(0, 32) || "kg");
  if (req.body?.category !== undefined) pushUpdate("category", String(req.body.category).trim().slice(0, 80) || "Vegetables");
  if (req.body?.description !== undefined) pushUpdate("description", String(req.body.description).trim().slice(0, 400) || null);
  if (req.body?.imageUrl !== undefined) {
    pushUpdate("image_url", req.body.imageUrl ? String(req.body.imageUrl).trim().slice(0, 2000000) : null);
  }
  if (req.body?.isActive !== undefined) pushUpdate("is_active", Boolean(req.body.isActive));

  if (!updates.length) throw new AppError("No updates provided.", 400, "THELA_ITEM_NO_UPDATES");

  const { rows } = await query(
    `update thela_items set ${updates.join(", ")}, updated_at = now()
      where id = $1 and thela_user_id = $2 and deleted_at is null
      returning *`,
    params,
  );
  if (!rows[0]) throw new AppError("Thela item not found.", 404, "THELA_ITEM_NOT_FOUND");
  await query(
    "update profiles set broadcast_at = now() where id = $1 and is_broadcasting = true",
    [req.auth.profile.id],
  ).catch(() => null);
  res.json({ success: true, data: serializeThelaItem(rows[0]) });
}));

router.delete("/items/:itemId", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `update thela_items set deleted_at = now(), is_active = false, updated_at = now()
      where id = $1 and thela_user_id = $2 and deleted_at is null
      returning id`,
    [req.params.itemId, req.auth.profile.id],
  );
  if (!rows[0]) throw new AppError("Thela item not found.", 404, "THELA_ITEM_NOT_FOUND");
  res.json({ success: true, data: { id: rows[0].id, deleted: true } });
}));

// ── Thela Reservations & OTP Verification (NO orders for Thelas) ─────────────
router.get("/reservations", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const rows = await withTransaction(async (client) => {
    await expireThelaReservations(client, { thelaUserId: req.auth.profile.id });
    const result = await client.query(
      `select
       tr.id,
       tr.thela_item_id,
       tr.quantity,
       tr.item_price_paise,
       tr.reservation_fee_paise,
       tr.status,
       tr.payment_method,
       tr.customer_note,
       tr.fulfilled_at,
       tr.expires_at,
       tr.created_at,
       ti.name as item_name,
       ti.unit as item_unit,
       c.full_name as customer_name,
       c.phone as customer_phone
     from thela_reservations tr
     join thela_items ti on ti.id = tr.thela_item_id
     join profiles c on c.id = tr.customer_user_id
     where tr.thela_user_id = $1
     order by
       case when tr.status = 'reserved' then 0 else 1 end,
       tr.created_at desc
       limit 100`,
      [req.auth.profile.id],
    );
    return result.rows;
  });
  res.json({ success: true, data: rows });
}));

router.get("/stop-requests", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select
       sr.id,
       sr.customer_lat,
       sr.customer_lon,
       sr.status,
       sr.created_at,
       c.full_name as customer_name
     from thela_stop_requests sr
     join profiles c on c.id = sr.customer_user_id
     where sr.thela_user_id = $1
       and sr.status = 'pending'
       and sr.created_at > now() - interval '60 minutes'
     order by sr.created_at desc
     limit 20`,
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

router.patch("/stop-requests/:stopRequestId", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const nextStatus = ["acknowledged", "dismissed"].includes(req.body?.status) ? req.body.status : "acknowledged";
  const { rows } = await query(
    `update thela_stop_requests
        set status = $3
      where id = $1
        and thela_user_id = $2
      returning id, status`,
    [req.params.stopRequestId, req.auth.profile.id, nextStatus],
  );
  if (!rows[0]) throw new AppError("Stop request not found.", 404, "THELA_STOP_REQUEST_NOT_FOUND");
  res.json({ success: true, data: rows[0] });
}));

router.post("/reservations/lookup-otp", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const otp = String(req.body?.otp || "").trim();
  if (!/^\d{4,6}$/.test(otp)) {
    throw new AppError("Enter the 4-digit customer OTP.", 400, "THELA_OTP_INVALID");
  }
  const rows = await withTransaction(async (client) => {
    await expireThelaReservations(client, { thelaUserId: req.auth.profile.id });
    const result = await client.query(
      `select
       tr.id,
       tr.thela_item_id,
       tr.quantity,
       tr.item_price_paise,
       tr.reservation_fee_paise,
       tr.status,
       tr.customer_note,
       tr.expires_at,
       tr.created_at,
       ti.name as item_name,
       ti.unit as item_unit,
       c.full_name as customer_name,
       c.phone as customer_phone
     from thela_reservations tr
     join thela_items ti on ti.id = tr.thela_item_id
     join profiles c on c.id = tr.customer_user_id
     where tr.thela_user_id = $1
       and tr.otp_code = $2
       and tr.status = 'reserved'
       and tr.expires_at > now()
       order by tr.created_at desc`,
      [req.auth.profile.id, otp],
    );
    return result.rows;
  });
  if (!rows.length) {
    throw new AppError("No active reservation matches that OTP.", 404, "THELA_OTP_NOT_FOUND");
  }
  res.json({ success: true, data: rows });
}));

router.post("/reservations/verify-otp", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const otp = String(req.body?.otp || "").trim();
  const reservationId = req.body?.reservationId ? String(req.body.reservationId).trim() : null;
  if (!/^\d{4,6}$/.test(otp)) {
    throw new AppError("Enter the 4-digit customer OTP.", 400, "THELA_OTP_INVALID");
  }
  const claimed = await withTransaction(async (client) => {
    await expireThelaReservations(client, { thelaUserId: req.auth.profile.id });
    const { rows } = await client.query(
      `update thela_reservations
        set status = 'fulfilled',
            fulfilled_at = now(),
            updated_at = now()
      where thela_user_id = $1
        and otp_code = $2
        and status = 'reserved'
        and expires_at > now()
        and ($3::uuid is null or id = $3)
        returning *`,
      [req.auth.profile.id, otp, reservationId],
    );
    return rows[0] || null;
  });
  if (!claimed) {
    throw new AppError("No active reservation matches that OTP.", 404, "THELA_OTP_NOT_FOUND");
  }
  void Promise.allSettled([
    sendNotification("USER", claimed.customer_user_id, {
      title: "Reservation OTP Claimed!",
      body: `Your OTP (${otp}) was claimed at ${req.auth.profile.full_name || "the street cart"}. Enjoy your items!`,
      type: "thela_reservation_claimed",
      data: { event: "thela_reservation_claimed", reservationId: claimed.id, thelaId: req.auth.profile.id },
    }),
    sendNotification("VENDOR", req.auth.profile.id, {
      title: "Handover Complete!",
      body: `OTP ${otp} verified and claimed.`,
      type: "thela_reservation_claimed",
      data: { event: "thela_reservation_claimed", reservationId: claimed.id },
    }),
  ]);
  res.json({ success: true, data: claimed });
}));

// ── Customer Reservation Flows (₹1 per item BlipOut platform fee) ─────────────
router.get("/my-reservations", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  const rows = await withTransaction(async (client) => {
    await expireThelaReservations(client, { customerUserId: req.auth.profile.id });
    const result = await client.query(
      `select
       tr.*,
       ti.name as item_name,
       ti.unit as item_unit,
       v.full_name as thela_name,
       v.thela_area as thela_area
     from thela_reservations tr
     join thela_items ti on ti.id = tr.thela_item_id
     join profiles v on v.id = tr.thela_user_id
     where tr.customer_user_id = $1
     order by tr.created_at desc
       limit 50`,
      [req.auth.profile.id],
    );
    return result.rows;
  });
  res.json({ success: true, data: rows });
}));

router.post("/items/:itemId/reserve/razorpay-order", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  assertRazorpayConfigured();
  const quantity = Math.floor(Number(req.body?.quantity ?? 1));
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError("Quantity must be at least 1.", 400, "THELA_RESERVE_QUANTITY_INVALID");
  }
  const { rows } = await query(
    `select ti.*, v.full_name as thela_name
       from thela_items ti
       join profiles v on v.id = ti.thela_user_id
      where ti.id = $1 and ti.deleted_at is null and ti.is_active = true
        and v.default_role = $2 and v.deleted_at is null`,
    [req.params.itemId, ROLES.THELA_VENDOR],
  );
  if (!rows[0]) throw new AppError("Thela item not found.", 404, "THELA_ITEM_NOT_FOUND");
  if (Number(rows[0].stock_qty) < quantity) {
    throw new AppError(`Only ${rows[0].stock_qty} ${rows[0].unit} available to reserve.`, 409, "OUT_OF_STOCK");
  }

  const feePaise = quantity * THELA_RESERVATION_FEE_PAISE;
  const order = await createRazorpayOrder({
    amount: feePaise,
    currency: "INR",
    receipt: `thl_${Date.now()}`,
    notes: {
      purpose: "thela_reservation_fee",
      thelaItemId: rows[0].id,
      customerId: req.auth.profile.id,
      quantity: String(quantity),
    },
  });

  res.status(201).json({
    success: true,
    data: {
      razorpayOrderId: order.id,
      amountPaise: feePaise,
      keyId: env.razorpayKeyId,
      itemName: rows[0].name,
      thelaName: rows[0].thela_name || "Street Cart",
    },
  });
}));

router.post("/items/:itemId/reserve", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  const quantity = Math.floor(Number(req.body?.quantity ?? 1));
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError("Quantity must be at least 1.", 400, "THELA_RESERVE_QUANTITY_INVALID");
  }
  const paymentMethod = req.body?.paymentMethod === "razorpay" ? "razorpay" : "wallet";
  const note = req.body?.note ? String(req.body.note).trim().slice(0, 300) : null;

  let gatewayOrderId = null;
  let gatewayPaymentId = null;

  const feePaise = quantity * THELA_RESERVATION_FEE_PAISE;
  const feeRupees = quantity * THELA_RESERVATION_FEE_RUPEES;

  if (paymentMethod === "razorpay") {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body || {};
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new AppError("Razorpay payment verification fields are required.", 400, "PAYMENT_VERIFICATION_REQUIRED");
    }
    verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    const paidOrder = await fetchPaidRazorpayOrder(razorpayOrderId);
    if (!paidOrder || Number(paidOrder.amount) < feePaise) {
      throw new AppError(`Razorpay payment is not settled for the ₹${feeRupees} reservation fee.`, 402, "PAYMENT_NOT_CAPTURED");
    }
    if (String(paidOrder.notes?.purpose || "") !== "thela_reservation_fee") {
      throw new AppError("Razorpay order is not valid for a Thela reservation.", 400, "PAYMENT_PURPOSE_MISMATCH");
    }
    if (String(paidOrder.notes?.customerId || "") !== String(req.auth.profile.id)) {
      throw new AppError("Razorpay order belongs to a different account.", 403, "PAYMENT_OWNER_MISMATCH");
    }
    if (String(paidOrder.notes?.thelaItemId || "") !== String(req.params.itemId)) {
      throw new AppError("Razorpay order does not match this item.", 400, "PAYMENT_ITEM_MISMATCH");
    }
    if (Number(paidOrder.notes?.quantity || 0) !== quantity) {
      throw new AppError("Razorpay order does not match this quantity.", 400, "PAYMENT_QUANTITY_MISMATCH");
    }
    gatewayOrderId = razorpayOrderId;
    gatewayPaymentId = razorpayPaymentId;
  }

  const result = await withTransaction(async (client) => {
    await expireThelaReservations(client, { itemId: req.params.itemId });
    if (gatewayOrderId || gatewayPaymentId) {
      const existingRes = await client.query(
        `select * from thela_reservations
          where gateway_order_id = $1 or gateway_payment_id = $2
          limit 1`,
        [gatewayOrderId, gatewayPaymentId],
      );
      if (existingRes.rowCount) {
        return {
          reservation: existingRes.rows[0],
          otpCode: existingRes.rows[0].otp_code,
          reservationFeeRupees: Number(existingRes.rows[0].reservation_fee_paise || feePaise) / 100,
          itemName: "",
          thelaName: "",
          alreadyCreated: true,
        };
      }
    }
    const itemRes = await client.query(
      `select ti.*, v.full_name as thela_name
         from thela_items ti
         join profiles v on v.id = ti.thela_user_id
        where ti.id = $1 and ti.deleted_at is null and ti.is_active = true
          and v.default_role = $2 and v.deleted_at is null
        for update of ti`,
      [req.params.itemId, ROLES.THELA_VENDOR],
    );
    if (!itemRes.rowCount) {
      throw new AppError("This street cart item is no longer available.", 404, "THELA_ITEM_NOT_FOUND");
    }
    const item = itemRes.rows[0];

    if (gatewayOrderId || gatewayPaymentId) {
      const retryRes = await client.query(
        `select * from thela_reservations
          where gateway_order_id = $1 or gateway_payment_id = $2
          limit 1`,
        [gatewayOrderId, gatewayPaymentId],
      );
      if (retryRes.rowCount) {
        return {
          reservation: retryRes.rows[0],
          otpCode: retryRes.rows[0].otp_code,
          reservationFeeRupees: Number(retryRes.rows[0].reservation_fee_paise || feePaise) / 100,
          itemName: "",
          thelaName: "",
          alreadyCreated: true,
        };
      }
    }

    if (Number(item.stock_qty) < quantity) {
      throw new AppError(
        `Only ${item.stock_qty} ${item.unit} of ${item.name} left to reserve.`,
        409,
        "OUT_OF_STOCK",
      );
    }

    const reservationId = crypto.randomUUID();
    if (paymentMethod === "wallet") {
      await debitWallet(client, {
        userId: req.auth.profile.id,
        amount: feeRupees,
        transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
        referenceType: "thela_reservation",
        referenceId: reservationId,
        note: `BlipOut platform fee (₹${feeRupees} for ${quantity} × ${item.name})`,
      });
    }

    await client.query(
      `update thela_items set stock_qty = stock_qty - $2, updated_at = now() where id = $1`,
      [item.id, quantity],
    );

    const otpCode = generate4DigitOtp();
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);

    const inserted = await client.query(
      `insert into thela_reservations (
         id, thela_user_id, thela_item_id, customer_user_id, quantity,
         item_price_paise, reservation_fee_paise, otp_code, status,
         payment_method, gateway_order_id, gateway_payment_id, customer_note, expires_at
       )
       values ($1,$2,$3,$4,$5,$6,$7,$8,'reserved',$9,$10,$11,$12,$13)
       returning *`,
      [
        reservationId,
        item.thela_user_id,
        item.id,
        req.auth.profile.id,
        quantity,
        Number(item.price_paise),
        feePaise,
        otpCode,
        paymentMethod,
        gatewayOrderId,
        gatewayPaymentId,
        note,
        expiresAt,
      ],
    );

    return {
      reservation: inserted.rows[0],
      otpCode,
      reservationFeeRupees: feeRupees,
      itemName: item.name,
      thelaName: item.thela_name || "Street Cart",
    };
  });

  res.status(201).json({ success: true, data: result });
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
  const lat = Number(req.body?.latitude ?? req.body?.lat);
  const lng = Number(req.body?.longitude ?? req.body?.lng);
  const radius = Math.max(50, Math.min(200, Math.round(Number(req.body?.notifyRadiusMeters || 200))));
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    await query(
      `update profiles set last_latitude = $2, last_longitude = $3, updated_at = now() where id = $1`,
      [req.auth.profile.id, lat, lng],
    );
  }
  const { rows } = await query(
    `insert into thela_followers(thela_user_id, follower_user_id, notify_radius_meters) values($1,$2,$3)
     on conflict(thela_user_id, follower_user_id) do update set notify_radius_meters = excluded.notify_radius_meters
     returning id, thela_user_id, follower_user_id, notify_radius_meters, created_at`,
    [req.params.thelaUserId, req.auth.profile.id, radius],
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
        and p.broadcast_at > now() - interval '12 hours'`,
    [req.params.thelaUserId, ROLES.THELA_VENDOR],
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
  void notifyThelaStop({ thelaUserId: req.params.thelaUserId, customerName: req.auth.profile.full_name || "A nearby customer" }).catch(() => null);
  res.status(201).json({ success: true, data: rows[0] });
}));

// ── Customer followed Thela IDs ──────────────────────────────────────────────
router.get("/following", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select thela_user_id, least(coalesce(notify_radius_meters, 200), 200) as notify_radius_meters
       from thela_followers
      where follower_user_id = $1`,
    [req.auth.profile.id],
  );
  res.json({ success: true, data: rows });
}));

// ── Customer <-> Thela Chat & WebRTC Voice Call Signaling ────────────────────
const ALLOWED_MESSAGE_TYPES = new Set([
  "text",
  "image",
  "call_offer",
  "call_answer",
  "call_ice",
  "call_end",
  "call_reject",
]);

router.get("/messages", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select distinct on (m.customer_user_id)
            m.customer_user_id,
            coalesce(nullif(c.full_name, ''), 'Customer') as customer_name,
            m.message_type,
            m.message_text,
            m.sender_role,
            m.created_at,
            (
              select count(*)::int
                from thela_messages um
               where um.thela_user_id = $1
                 and um.customer_user_id = m.customer_user_id
                 and um.sender_role = 'customer'
                 and um.read_at is null
            ) as unread_count,
            exists(
              select 1
                from thela_messages cm
               where cm.thela_user_id = $1
                 and cm.customer_user_id = m.customer_user_id
                 and cm.sender_role = 'customer'
                 and cm.message_type = 'call_offer'
                 and cm.created_at > now() - interval '60 seconds'
                 and not exists (
                   select 1
                     from thela_messages em
                    where em.thela_user_id = $1
                      and em.customer_user_id = m.customer_user_id
                      and em.message_type in ('call_answer', 'call_end', 'call_reject')
                      and em.created_at >= cm.created_at
                 )
            ) as has_active_call
       from thela_messages m
       join profiles c on c.id = m.customer_user_id
      where m.thela_user_id = $1
      order by m.customer_user_id, m.created_at desc`,
    [req.auth.profile.id],
  );
  rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json({ success: true, data: rows });
}));

router.get("/messages/:customerUserId", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select *
       from (
         select *
           from thela_messages
          where thela_user_id = $1
            and customer_user_id = $2
          order by created_at desc
          limit 120
       ) recent
      order by created_at asc`,
    [req.auth.profile.id, req.params.customerUserId],
  );
  await query(
    `update thela_messages
        set read_at = now()
      where thela_user_id = $1
        and customer_user_id = $2
        and sender_role = 'customer'
        and read_at is null`,
    [req.auth.profile.id, req.params.customerUserId],
  ).catch(() => null);
  res.json({ success: true, data: rows });
}));

router.post("/messages/:customerUserId", requireRole(ROLES.THELA_VENDOR), asyncHandler(async (req, res) => {
  const messageType = ALLOWED_MESSAGE_TYPES.has(req.body?.messageType) ? req.body.messageType : "text";
  const messageText = String(req.body?.messageText || "").trim().slice(0, 1000);
  const payloadJson = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};

  if (messageType === "call_offer") {
    throw new AppError("Outbound calling is disabled for Street Cart accounts.", 403, "THELA_OUTBOUND_CALL_DISABLED");
  }
  if (messageType === "text" && !messageText) {
    throw new AppError("Message cannot be empty.", 400, "MESSAGE_EMPTY");
  }
  if (messageType === "image" && (!payloadJson?.imageUrl || !String(payloadJson.imageUrl).startsWith("/uploads/chat-photos/"))) {
    throw new AppError("Invalid chat photo URL.", 400, "INVALID_PHOTO");
  }
  if ((messageType === "text" || messageType === "image") && messageText) {
    const mod = moderateMessageText(messageText);
    if (mod.status === "blocked") {
      alertTelegramModeration({ surface: "thela_chat", actorName: req.auth.profile.full_name, role: "thela_vendor", snippet: messageText });
      throw new AppError(mod.note, 400, "MESSAGE_MODERATION_BLOCKED");
    }
  }

  const { rows } = await query(
    `insert into thela_messages (
       thela_user_id, customer_user_id, sender_user_id, sender_role, message_type, message_text, payload_json
     )
     values ($1, $2, $1, 'thela_vendor', $3, $4, $5::jsonb)
     returning *`,
    [req.auth.profile.id, req.params.customerUserId, messageType, messageText || null, JSON.stringify(payloadJson)],
  );

  if (messageType === "text" || messageType === "image" || messageType === "call_offer") {
    void sendNotification("USER", req.params.customerUserId, {
      title: messageType === "call_offer"
        ? `Incoming voice call from ${req.auth.profile.full_name || "Street Cart"}`
        : messageType === "image"
          ? `Photo from ${req.auth.profile.full_name || "Street Cart"}`
          : `Message from ${req.auth.profile.full_name || "Street Cart"}`,
      body: messageType === "call_offer" ? "Tap to answer in BlipOut." : (messageText || "Sent a photo").slice(0, 120),
      type: messageType === "call_offer" ? "thela_call" : "thela_message",
      data: { event: messageType === "call_offer" ? "thela_call" : "thela_message", thelaId: req.auth.profile.id },
    }).catch(() => null);
  }

  res.status(201).json({ success: true, data: rows[0] });
}));

async function assertThelaChatTarget(userId) {
  const { rows } = await query(
    "select id from profiles where id=$1 and default_role=$2 and deleted_at is null and coalesce(is_active,true)=true",
    [userId, ROLES.THELA_VENDOR],
  );
  if (!rows[0]) throw new AppError("This account is not an available street cart. Use the order-restricted store chat.", 403, "THELA_CHAT_TARGET_INVALID");
}

router.get("/:thelaUserId/messages", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  await assertThelaChatTarget(req.params.thelaUserId);
  const { rows } = await query(
    `select *
       from (
         select *
           from thela_messages
          where thela_user_id = $1
            and customer_user_id = $2
          order by created_at desc
          limit 120
       ) recent
      order by created_at asc`,
    [req.params.thelaUserId, req.auth.profile.id],
  );
  await query(
    `update thela_messages
        set read_at = now()
      where thela_user_id = $1
        and customer_user_id = $2
        and sender_role = 'thela_vendor'
        and read_at is null`,
    [req.params.thelaUserId, req.auth.profile.id],
  ).catch(() => null);
  res.json({ success: true, data: rows });
}));

router.post("/:thelaUserId/messages", requireRole(ROLES.CUSTOMER), asyncHandler(async (req, res) => {
  await assertThelaChatTarget(req.params.thelaUserId);
  const messageType = ALLOWED_MESSAGE_TYPES.has(req.body?.messageType) ? req.body.messageType : "text";
  const messageText = String(req.body?.messageText || "").trim().slice(0, 1000);
  const payloadJson = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};

  if (messageType === "call_offer") {
    throw new AppError("Use the BlipOut Phone Dialer to call this street cart (within 200m).", 400, "USE_BLIPOUT_DIALER");
  }
  if (messageType === "text" && !messageText) {
    throw new AppError("Message cannot be empty.", 400, "MESSAGE_EMPTY");
  }
  if (messageType === "image" && (!payloadJson?.imageUrl || !String(payloadJson.imageUrl).startsWith("/uploads/chat-photos/"))) {
    throw new AppError("Invalid chat photo URL.", 400, "INVALID_PHOTO");
  }
  if ((messageType === "text" || messageType === "image") && messageText) {
    const mod = moderateMessageText(messageText);
    if (mod.status === "blocked") {
      alertTelegramModeration({ surface: "thela_chat", actorName: req.auth.profile.full_name, role: "customer", snippet: messageText });
      throw new AppError(mod.note, 400, "MESSAGE_MODERATION_BLOCKED");
    }
  }

  const { rows } = await query(
    `insert into thela_messages (
       thela_user_id, customer_user_id, sender_user_id, sender_role, message_type, message_text, payload_json
     )
     values ($1, $2, $2, 'customer', $3, $4, $5::jsonb)
     returning *`,
    [req.params.thelaUserId, req.auth.profile.id, messageType, messageText || null, JSON.stringify(payloadJson)],
  );

  if (messageType === "text" || messageType === "image") {
    const allowedCheck = await query(
      `select exists (
          select 1 from thela_stop_requests
           where customer_user_id = $1 and thela_user_id = $2
             and created_at > now() - interval '24 hours'
       ) or exists (
          select 1 from thela_reservations
           where customer_user_id = $1 and thela_user_id = $2
             and (status = 'reserved' or created_at > now() - interval '7 days')
       ) as ok`,
      [req.auth.profile.id, req.params.thelaUserId],
    );
    if (allowedCheck.rows[0]?.ok) {
      void sendNotification("VENDOR", req.params.thelaUserId, {
        title: messageType === "image"
          ? `Photo from ${req.auth.profile.full_name || "Customer"}`
          : `Message from ${req.auth.profile.full_name || "Customer"}`,
        body: (messageText || "Sent a photo").slice(0, 120),
        type: "thela_message",
        data: { event: "thela_message", customerId: req.auth.profile.id },
      }).catch(() => null);
    }
  }

  res.status(201).json({ success: true, data: rows[0] });
}));

export default router;
