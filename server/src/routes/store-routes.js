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
import bcrypt from "bcryptjs";
import { ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { AppError } from "../utils/app-error.js";
import { getStoreProductTierStatus } from "../services/product-tier-service.js";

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
      const profileRes = await client.query(
        `insert into profiles (email, phone, full_name, default_role, password_hash, email_verified, is_active)
         values ($1, $2, $3, $4, $5, true, true)
         returning id, email, phone, full_name, default_role, is_active, created_at`,
        [email, phone, fullName, ROLES.LOCAL_MOBILITY_PROVIDER, passwordHash],
      );
      const profile = profileRes.rows[0];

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

export default router;
