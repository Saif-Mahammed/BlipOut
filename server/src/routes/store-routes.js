import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getMyStores,
  getPublicStores,
  getStoreMenuQr,
  getStorePayout,
  payStoreVisibility,
  registerStore,
  updateStorePayout,
  updateMyStore,
  submitStoreKyc,
  uploadStoreBanner,
  uploadStoreLogo,
  postStoreInquiry,
  getMyStoreInquiries,
  getStoreInquiries,
  postStoreInquiryReply,
  postStoreSubscription,
} from "../controllers/store-controller.js";
import { getMyStoreAnalytics } from "../controllers/marketing-controller.js";
import { requireRole } from "../middleware/require-role.js";
import { storeAssetUpload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { createStoreSchema, payoutSetupSchema, sellerKycSchema, updateStoreSchema } from "../validators/store.js";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { AppError } from "../utils/app-error.js";
import { getStoreProductTierStatus } from "../services/product-tier-service.js";
import { sendNotification } from "../services/notification-service.js";
import { alertTelegramModeration, moderateMessageText } from "../services/moderation-service.js";
import { ORDER_REQUIRED_MSG, STORE_CONTACT_ORDER_SQL, findEligibleStoreOrder } from "../services/store-order-access.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { generateStoreBrandImage } from "../services/store-ai-image-service.js";
import { updateStoreBrandAsset } from "../services/store-service.js";

const router = Router();

router.get("/public", asyncHandler(getPublicStores));
router.post("/:storeId/inquiries", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(postStoreInquiry));
router.get("/:storeId/my-inquiries", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(getMyStoreInquiries));
router.get("/:storeId/inquiries", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getStoreInquiries));
router.post("/:storeId/inquiries/:inquiryId/reply", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(postStoreInquiryReply));
router.post("/:storeId/subscription", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(postStoreSubscription));
router.get(
  "/:storeId/product-tier",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      "select id, owner_user_id, product_tier, product_limit, product_tier_expires_at from stores where id = $1 and deleted_at is null",
      [req.params.storeId],
    );
    const store = rows[0];
    if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
      throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
    }
    const status = await getStoreProductTierStatus({ query }, store);
    res.json({ success: true, data: status });
  }),
);
router.get("/mine", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(getMyStores));
router.post(
  "/:storeId/kyc",
  requireRole(ROLES.STORE_OWNER),
  validate({ body: sellerKycSchema }),
  asyncHandler(submitStoreKyc),
);
router.post(
  "/",
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: createStoreSchema }),
  asyncHandler(async (req, res) => {
    if (req.auth.profile.default_role === ROLES.THELA_VENDOR) {
      return res.status(201).json({
        success: true,
        data: {
          id: req.auth.profile.id,
          owner_user_id: req.auth.profile.id,
          business_name: req.body.businessName || req.auth.profile.full_name || "Street Cart",
          vendor_type: "THELA",
          onboarding_status: "approved",
        },
      });
    }
    return registerStore(req, res);
  })
);
router.post(
  "/:storeId/logo",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  storeAssetUpload.single("image"),
  asyncHandler(uploadStoreLogo)
);
router.post(
  "/:storeId/banner",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  storeAssetUpload.single("image"),
  asyncHandler(uploadStoreBanner)
);
router.post(
  "/:storeId/generate-asset",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  createRateLimiter({ prefix: "store-ai-image", max: 10, windowMs: 60000, keyBy: "user", requireRedis: process.env.NODE_ENV === "production" }),
  asyncHandler(async (req, res) => {
    const assetType = req.body?.type === "banner" ? "banner" : "logo";
    const style = typeof req.body?.style === "string" ? req.body.style.slice(0, 120) : "";
    const customPrompt = typeof req.body?.prompt === "string" ? req.body.prompt.slice(0, 260) : "";

    const existingRes = await query("select * from stores where id = $1 and deleted_at is null", [req.params.storeId]);
    const existingStore = existingRes.rows[0];
    if (!existingStore) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    if (req.auth.profile.default_role !== ROLES.ADMIN && String(existingStore.owner_user_id) !== String(req.auth.profile.id)) {
      throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
    }

    const { assetUrl, provider } = await generateStoreBrandImage({
      store: existingStore,
      assetType,
      style,
      customPrompt,
    });

    const data = await withTransaction((client) =>
      updateStoreBrandAsset(client, {
        actor: req.auth,
        storeId: existingStore.id,
        assetType,
        assetUrl,
      }),
    );

    res.status(201).json({ success: true, data: { ...data, provider, asset_type: assetType, asset_url: assetUrl } });
  }),
);
router.get(
  "/:storeId/menu-qr",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getStoreMenuQr)
);
router.get(
  "/:storeId/analytics",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getMyStoreAnalytics)
);
router.post(
  "/:storeId/visibility-payment",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(payStoreVisibility)
);
router.get(
  "/:storeId/payout-setup",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(getStorePayout)
);
router.patch(
  "/:storeId/payout-setup",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  validate({ body: payoutSetupSchema }),
  asyncHandler(updateStorePayout)
);
router.patch(
  "/:storeId",
  requireRole(ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.ADMIN),
  validate({ body: updateStoreSchema }),
  asyncHandler(updateMyStore)
);

router.get(
  "/:storeId/delivery-partners",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const storeRes = await query(
      "select id, owner_user_id from stores where id = $1 and deleted_at is null",
      [req.params.storeId],
    );
    const store = storeRes.rows[0];
    if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
      throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
    }
    const { rows } = await query(
      `select dp.id, dp.user_id, dp.phone, dp.vehicle_type, dp.status, dp.is_available, dp.rating_avg, dp.created_at,
              p.full_name, p.email, p.is_active,
              (select count(*)::int from orders o where o.delivery_partner_id = dp.id and o.status in ('confirmed','accepted','preparing','ready_for_pickup','out_for_delivery') and o.deleted_at is null) as active_orders
       from delivery_partners dp
       join profiles p on p.id = dp.user_id
       where dp.store_id = $1 and p.deleted_at is null
       order by dp.created_at desc`,
      [store.id],
    );
    res.json({ success: true, data: rows });
  }),
);

router.post(
  "/:storeId/delivery-partners",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const password = String(req.body?.password || "");
    const vehicleType = String(req.body?.vehicleType || "two_wheeler").trim();

    if (fullName.length < 2) throw new AppError("Driver full name is required.", 400, "VALIDATION_ERROR");
    if (!email.includes("@")) throw new AppError("Valid driver email is required.", 400, "VALIDATION_ERROR");
    if (phone.length < 10) throw new AppError("Valid driver phone number is required.", 400, "VALIDATION_ERROR");
    if (password.length < 6) throw new AppError("Password must be at least 6 characters.", 400, "VALIDATION_ERROR");

    const created = await withTransaction(async (client) => {
      const storeRes = await client.query(
        "select id, owner_user_id, business_name from stores where id = $1 and deleted_at is null",
        [req.params.storeId],
      );
      const store = storeRes.rows[0];
      if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
      if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
        throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
      }

      const existing = await client.query(
        "select id from profiles where lower(email) = $1 and deleted_at is null",
        [email],
      );
      if (existing.rowCount) {
        throw new AppError("An account with this email already exists.", 409, "EMAIL_ALREADY_EXISTS");
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const authSubject = `local:${crypto.randomUUID()}`;
      const profileRes = await client.query(
        `insert into profiles (auth_subject, auth_provider, email, phone, full_name, default_role, password_hash, email_verified, is_active)
         values ($1, 'local', $2, $3, $4, $5, $6, true, true)
         returning id, email, phone, full_name, default_role, is_active, created_at`,
        [authSubject, email, phone, fullName, ROLES.LOCAL_MOBILITY_PROVIDER, passwordHash],
      );
      const profile = profileRes.rows[0];

      await client.query(
        `insert into user_roles (user_id, role_id)
         select $1, id from roles where key = $2
         on conflict (user_id, role_id) do nothing`,
        [profile.id, ROLES.LOCAL_MOBILITY_PROVIDER],
      );

      const partnerRes = await client.query(
        `insert into delivery_partners (user_id, store_id, phone, vehicle_type, status, is_available)
         values ($1, $2, $3, $4, 'approved', true)
         returning id, user_id, store_id, phone, vehicle_type, status, is_available, created_at`,
        [profile.id, store.id, phone, vehicleType],
      );

      return {
        ...partnerRes.rows[0],
        full_name: profile.full_name,
        email: profile.email,
        is_active: profile.is_active,
        store_name: store.business_name,
      };
    });

    res.status(201).json({ success: true, data: created });
  }),
);

router.patch(
  "/:storeId/delivery-partners/:partnerId",
  requireRole(ROLES.STORE_OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const storeRes = await query(
      "select id, owner_user_id from stores where id = $1 and deleted_at is null",
      [req.params.storeId],
    );
    const store = storeRes.rows[0];
    if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
      throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
    }

    const partnerRes = await query(
      "select id, user_id from delivery_partners where id = $1 and store_id = $2",
      [req.params.partnerId, store.id],
    );
    const partner = partnerRes.rows[0];
    if (!partner) throw new AppError("Delivery partner not found for this store.", 404, "PARTNER_NOT_FOUND");

    if (typeof req.body?.password === "string" && req.body.password.length >= 6) {
      const passwordHash = await bcrypt.hash(req.body.password, 12);
      await query("update profiles set password_hash = $2, updated_at = now() where id = $1", [partner.user_id, passwordHash]);
    }

    const nextStatus = ["approved", "suspended"].includes(req.body?.status) ? req.body.status : null;
    const nextAvailable = typeof req.body?.isAvailable === "boolean" ? req.body.isAvailable : null;

    const { rows } = await query(
      `update delivery_partners
       set status = coalesce($2, status),
           is_available = coalesce($3, is_available),
           updated_at = now()
       where id = $1
       returning *`,
      [partner.id, nextStatus, nextAvailable],
    );
    res.json({ success: true, data: rows[0] });
  }),
);

const ALLOWED_STORE_MSG_TYPES = new Set([
  "text",
  "image",
  "call_offer",
  "call_answer",
  "call_ice",
  "call_end",
  "call_reject",
]);

async function assertStoreExists(storeId) {
  const { rows } = await query(
    "select id, owner_user_id, business_name from stores where id = $1 and deleted_at is null",
    [storeId],
  );
  if (!rows[0]) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  return rows[0];
}

async function assertStoreOwner(req, storeId) {
  const store = await assertStoreExists(storeId);
  if (req.auth.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(req.auth.profile.id)) {
    throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
  }
  return store;
}

router.get("/:storeId/contact-access", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  await assertStoreExists(req.params.storeId);
  if (req.auth.profile.default_role === ROLES.ADMIN) {
    return res.json({ success: true, data: { canContact: true, hasOrder: true, orderId: null, reason: null } });
  }
  const linkedOrder = await findEligibleStoreOrder(query, {
    customerId: req.auth.profile.id,
    storeId: req.params.storeId,
  });
  res.json({
    success: true,
    data: {
      canContact: Boolean(linkedOrder),
      hasOrder: Boolean(linkedOrder),
      orderId: linkedOrder?.id || null,
      orderStatus: linkedOrder?.status || null,
      reason: linkedOrder ? null : ORDER_REQUIRED_MSG,
    },
  });
}));

router.get("/:storeId/messages", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  await assertStoreExists(req.params.storeId);
  if (req.auth.profile.default_role !== ROLES.ADMIN) {
    const linkedOrder = await findEligibleStoreOrder(query, {
      customerId: req.auth.profile.id,
      storeId: req.params.storeId,
    });
    if (!linkedOrder) {
      throw new AppError(ORDER_REQUIRED_MSG, 403, "STORE_ORDER_REQUIRED");
    }
  }
  const { rows } = await query(
    `select *
       from (
         select *
           from store_messages
          where store_id = $1
            and customer_user_id = $2
          order by created_at desc
          limit 120
       ) recent
      order by created_at asc`,
    [req.params.storeId, req.auth.profile.id],
  );
  await query(
    `update store_messages
        set read_at = now()
      where store_id = $1
        and customer_user_id = $2
        and sender_role = 'store_owner'
        and read_at is null`,
    [req.params.storeId, req.auth.profile.id],
  ).catch(() => null);
  res.json({ success: true, data: rows });
}));

router.post("/:storeId/messages", requireRole(ROLES.CUSTOMER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const store = await assertStoreExists(req.params.storeId);
  const messageType = ALLOWED_STORE_MSG_TYPES.has(req.body?.messageType) ? req.body.messageType : "text";
  const isCleanupSignal = messageType === "call_end" || messageType === "call_reject";
  const messageText = isCleanupSignal ? "" : String(req.body?.messageText || "").trim().slice(0, 1000);
  const payloadJson = !isCleanupSignal && req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};

  // Strictly block direct store chat, photo, and call_offer signals unless a real order has been placed
  if (req.auth.profile.default_role !== ROLES.ADMIN) {
    const linkedOrder = await findEligibleStoreOrder(query, {
      customerId: req.auth.profile.id,
      storeId: store.id,
    });
    if (!linkedOrder) {
      if (isCleanupSignal) return res.json({ success: true, data: null });
      throw new AppError(ORDER_REQUIRED_MSG, 403, "STORE_ORDER_REQUIRED");
    }
  }
  if (messageType === "call_offer") {
    throw new AppError("Use the BlipOut Phone Dialer to call this store for your active order.", 400, "USE_BLIPOUT_DIALER");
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
      alertTelegramModeration({ surface: "store_chat", actorName: req.auth.profile.full_name, role: "customer", snippet: messageText });
      throw new AppError(mod.note, 400, "MESSAGE_MODERATION_BLOCKED");
    }
  }

  const { rows } = await query(
    `insert into store_messages (
       store_id, customer_user_id, sender_user_id, sender_role, message_type, message_text, payload_json
     )
     values ($1, $2, $2, 'customer', $3, $4, $5::jsonb)
     returning *`,
    [store.id, req.auth.profile.id, messageType, messageText || null, JSON.stringify(payloadJson)],
  );

  if (messageType === "text" || messageType === "image" || messageType === "call_offer") {
    void sendNotification("VENDOR", store.owner_user_id, {
      title: messageType === "call_offer"
        ? `Incoming voice call from ${req.auth.profile.full_name || "Customer"}`
        : messageType === "image"
          ? `Photo from ${req.auth.profile.full_name || "Customer"}`
          : `Message from ${req.auth.profile.full_name || "Customer"}`,
      body: messageType === "call_offer" ? "Open Store Messages to answer." : (messageText || "Sent a photo").slice(0, 120),
      type: messageType === "call_offer" ? "store_call" : "store_message",
      storeId: store.id,
      data: {
        event: messageType === "call_offer" ? "store_call" : "store_message",
        call: messageType === "call_offer",
        storeId: store.id,
        customerId: req.auth.profile.id,
      },
    }).catch(() => null);
  }

  res.status(201).json({ success: true, data: rows[0] });
}));

router.get("/:storeId/owner-messages", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const store = await assertStoreOwner(req, req.params.storeId);
  // Direct store-to-customer chat is disabled; moderated Q&A stays in Aria Relay.
  if (req.auth.profile.default_role !== ROLES.ADMIN) {
    return res.json({ success: true, data: [] });
  }
  const { rows } = await query(
    `select distinct on (m.customer_user_id)
            m.customer_user_id,
            'Order Customer' as customer_name,
            m.message_type,
            m.message_text,
            m.sender_role,
            m.created_at,
            (
              select count(*)::int
                from store_messages um
               where um.store_id = $1
                 and um.customer_user_id = m.customer_user_id
                 and um.sender_role = 'customer'
                 and um.read_at is null
            ) as unread_count,
            exists(
              select 1
                from store_messages cm
               where cm.store_id = $1
                 and cm.customer_user_id = m.customer_user_id
                 and cm.sender_role = 'customer'
                 and cm.message_type = 'call_offer'
                 and cm.created_at > now() - interval '60 seconds'
                 and not exists (
                   select 1
                     from store_messages em
                    where em.store_id = $1
                      and em.customer_user_id = m.customer_user_id
                      and em.message_type in ('call_answer', 'call_end', 'call_reject')
                      and em.created_at >= cm.created_at
                 )
            ) as has_active_call
       from store_messages m
      where m.store_id = $1
        and exists (
          select 1
            from orders o
           where o.store_id = $1
             and o.user_id = m.customer_user_id
             and o.deleted_at is null
            and ${STORE_CONTACT_ORDER_SQL}
        )
      order by m.customer_user_id, m.created_at desc`,
    [store.id],
  );
  rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json({ success: true, data: rows });
}));

router.get("/:storeId/owner-messages/:customerUserId", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const store = await assertStoreOwner(req, req.params.storeId);
  if (req.auth.profile.default_role !== ROLES.ADMIN) {
    const linkedOrder = await findEligibleStoreOrder(query, {
      customerId: req.params.customerUserId,
      storeId: store.id,
    });
    if (!linkedOrder) {
      throw new AppError(ORDER_REQUIRED_MSG, 403, "STORE_ORDER_REQUIRED");
    }
  }
  const { rows } = await query(
    `select *
       from (
         select *
           from store_messages
          where store_id = $1
            and customer_user_id = $2
          order by created_at desc
          limit 120
       ) recent
      order by created_at asc`,
    [store.id, req.params.customerUserId],
  );
  await query(
    `update store_messages
        set read_at = now()
      where store_id = $1
        and customer_user_id = $2
        and sender_role = 'customer'
        and read_at is null`,
    [store.id, req.params.customerUserId],
  ).catch(() => null);
  res.json({ success: true, data: rows });
}));

router.post("/:storeId/owner-messages/:customerUserId", requireRole(ROLES.STORE_OWNER, ROLES.ADMIN), asyncHandler(async (req, res) => {
  const store = await assertStoreOwner(req, req.params.storeId);
  const messageType = ALLOWED_STORE_MSG_TYPES.has(req.body?.messageType) ? req.body.messageType : "text";
  const isCleanupSignal = messageType === "call_end" || messageType === "call_reject";
  const messageText = isCleanupSignal ? "" : String(req.body?.messageText || "").trim().slice(0, 1000);
  const payloadJson = !isCleanupSignal && req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};

  if (messageType === "call_offer") {
    throw new AppError("Outbound calling is disabled for Store accounts.", 403, "STORE_OUTBOUND_CALL_DISABLED");
  }
  if (isCleanupSignal && req.auth.profile.default_role !== ROLES.ADMIN) {
    const linkedOrder = await findEligibleStoreOrder(query, { customerId: req.params.customerUserId, storeId: store.id });
    if (!linkedOrder) return res.json({ success: true, data: null });
  }
  if (!isCleanupSignal && req.auth.profile.default_role !== ROLES.ADMIN) {
    throw new AppError("Direct store-to-customer chat is disabled. Reply to customer questions through Aria Relay.", 403, "STORE_CHAT_DISABLED");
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
      alertTelegramModeration({ surface: "store_chat", actorName: store.business_name, role: "store_owner", snippet: messageText });
      throw new AppError(mod.note, 400, "MESSAGE_MODERATION_BLOCKED");
    }
  }

  const { rows } = await query(
    `insert into store_messages (
       store_id, customer_user_id, sender_user_id, sender_role, message_type, message_text, payload_json
     )
     values ($1, $2, $3, 'store_owner', $4, $5, $6::jsonb)
     returning *`,
    [store.id, req.params.customerUserId, req.auth.profile.id, messageType, messageText || null, JSON.stringify(payloadJson)],
  );

  if (messageType === "text" || messageType === "image" || messageType === "call_offer") {
    void sendNotification("USER", req.params.customerUserId, {
      title: messageType === "call_offer"
        ? `Incoming voice call from ${store.business_name || "Store"}`
        : messageType === "image"
          ? `Photo from ${store.business_name || "Store"}`
          : `Message from ${store.business_name || "Store"}`,
      body: messageType === "call_offer" ? "Tap to answer in BlipOut." : (messageText || "Sent a photo").slice(0, 120),
      type: messageType === "call_offer" ? "store_call" : "store_message",
      storeId: store.id,
      data: {
        event: messageType === "call_offer" ? "store_call" : "store_message",
        call: messageType === "call_offer",
        storeId: store.id,
      },
    }).catch(() => null);
  }

  res.status(201).json({ success: true, data: rows[0] });
}));

export default router;
