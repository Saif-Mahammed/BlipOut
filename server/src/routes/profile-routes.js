import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  getCurrentSessionBootstrap,
  getCurrentSessionProfile,
  getCurrentTermsStatus,
  acceptCurrentSessionDpdpNotice,
  updateCurrentSessionProfile,
} from "../controllers/profile-controller.js";
import { getMySpendingAnalytics } from "../controllers/marketing-controller.js";
import { deleteMySession, getMySessions } from "../controllers/session-controller.js";
import { updateProfileSchema } from "../validators/profile.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { AppError } from "../utils/app-error.js";
import bcrypt from "bcryptjs";
import { passwordSchema } from "../validators/auth.js";
import { normalizeIndianPhone, verifyMsg91SmsAccessToken } from "../services/otp-service.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/me", asyncHandler(getCurrentSessionProfile));
router.get("/password-status", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select password_hash is not null as has_password, email, phone from profiles where id = $1 and deleted_at is null limit 1",
    [req.auth.profile.id],
  );
  if (!rows[0]) throw new AppError("Profile not found.", 404, "PROFILE_NOT_FOUND");
  res.json({
    success: true,
    data: {
      hasPassword: Boolean(rows[0].has_password),
      email: rows[0].email || null,
      phone: rows[0].phone || null,
    },
  });
}));
router.post("/password", asyncHandler(async (req, res) => {
  const parsedNew = passwordSchema.safeParse(String(req.body?.newPassword || ""));
  if (!parsedNew.success) {
    throw new AppError(
      parsedNew.error.issues[0]?.message || "Password must be at least 8 characters with 1 uppercase letter and 1 number.",
      400,
      "PASSWORD_POLICY_FAILED",
    );
  }
  const { rows } = await query(
    "select id, password_hash from profiles where id = $1 and deleted_at is null and coalesce(is_active, true) = true limit 1",
    [req.auth.profile.id],
  );
  const profile = rows[0];
  if (!profile) throw new AppError("Profile not found.", 404, "PROFILE_NOT_FOUND");

  const hadPassword = Boolean(profile.password_hash);
  if (hadPassword) {
    const currentPassword = String(req.body?.currentPassword || "");
    if (!currentPassword) {
      throw new AppError("Enter your current password to change it.", 400, "CURRENT_PASSWORD_REQUIRED");
    }
    const ok = await bcrypt.compare(currentPassword, profile.password_hash);
    if (!ok) {
      throw new AppError("Current password is incorrect.", 401, "CURRENT_PASSWORD_INVALID");
    }
  }

  const nextHash = await bcrypt.hash(parsedNew.data, 12);
  await query(
    "update profiles set password_hash = $1, auth_provider = 'local', updated_at = now() where id = $2",
    [nextHash, profile.id],
  );

  res.json({
    success: true,
    data: {
      hasPassword: true,
      message: hadPassword
        ? "Password changed successfully."
        : "Password set! You can now sign in with your email and password.",
    },
  });
}));
router.post("/reset-password-sms", asyncHandler(async (req, res) => {
  const parsedNew = passwordSchema.safeParse(String(req.body?.newPassword || ""));
  if (!parsedNew.success) {
    throw new AppError(
      parsedNew.error.issues[0]?.message || "Password must be at least 8 characters with 1 uppercase letter and 1 number.",
      400,
      "PASSWORD_POLICY_FAILED",
    );
  }
  const verifiedPhone = await verifyMsg91SmsAccessToken(req.body?.accessToken);
  const { rows } = await query(
    "select id, phone from profiles where id = $1 and deleted_at is null and coalesce(is_active, true) = true limit 1",
    [req.auth.profile.id],
  );
  const profile = rows[0];
  if (!profile) throw new AppError("Profile not found.", 404, "PROFILE_NOT_FOUND");

  const profilePhone = profile.phone ? normalizeIndianPhone(profile.phone) : null;
  if (profilePhone && profilePhone !== verifiedPhone) {
    throw new AppError("That SMS OTP was verified for a different phone number.", 403, "PHONE_MISMATCH");
  }

  const nextHash = await bcrypt.hash(parsedNew.data, 12);
  await query(
    "update profiles set password_hash = $1, auth_provider = 'local', phone = coalesce(phone, $2), phone_verified = true, updated_at = now() where id = $3",
    [nextHash, verifiedPhone, profile.id],
  );
  res.json({
    success: true,
    data: {
      hasPassword: true,
      message: "Password reset via SMS OTP successfully.",
    },
  });
}));
router.get("/bootstrap", asyncHandler(getCurrentSessionBootstrap));
router.get("/terms-status", asyncHandler(getCurrentTermsStatus));
router.get("/incoming-calls", asyncHandler(async (req, res) => {
  const userId = req.auth.profile.id;
  const [thelaCalls, storeCalls] = await Promise.all([
    query(
      `select distinct on (m.thela_user_id)
              'thela' as kind,
              m.thela_user_id as peer_id,
              null::uuid as store_id,
              coalesce(nullif(p.full_name, ''), 'Street Cart') as peer_name,
              m.id as offer_id,
              m.created_at
         from thela_messages m
         join profiles p on p.id = m.thela_user_id
        where m.customer_user_id = $1
          and m.sender_role = 'thela_vendor'
          and m.message_type = 'call_offer'
          and m.created_at > now() - interval '60 seconds'
          and not exists (
            select 1
              from thela_messages em
             where em.thela_user_id = m.thela_user_id
               and em.customer_user_id = m.customer_user_id
               and em.message_type in ('call_answer', 'call_end', 'call_reject')
               and em.created_at >= m.created_at
          )
        order by m.thela_user_id, m.created_at desc`,
      [userId],
    ),
    query(
      `select distinct on (m.store_id)
              'store' as kind,
              m.store_id as peer_id,
              m.store_id as store_id,
              coalesce(nullif(s.business_name, ''), 'Store') as peer_name,
              m.id as offer_id,
              m.created_at
         from store_messages m
         join stores s on s.id = m.store_id
        where m.customer_user_id = $1
          and m.sender_role = 'store_owner'
          and m.message_type = 'call_offer'
          and m.created_at > now() - interval '60 seconds'
          and not exists (
            select 1
              from store_messages em
             where em.store_id = m.store_id
               and em.customer_user_id = m.customer_user_id
               and em.message_type in ('call_answer', 'call_end', 'call_reject')
               and em.created_at >= m.created_at
          )
        order by m.store_id, m.created_at desc`,
      [userId],
    ),
  ]);
  const calls = [...thelaCalls.rows, ...storeCalls.rows].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at),
  );
  res.json({ success: true, data: calls });
}));
router.get("/spending-analytics", asyncHandler(getMySpendingAnalytics));
router.get("/sessions", asyncHandler(getMySessions));
router.delete("/sessions/:sessionId", asyncHandler(deleteMySession));
router.post("/dpdp-notice", asyncHandler(acceptCurrentSessionDpdpNotice));
router.patch(
  "/me",
  validate({ body: updateProfileSchema }),
  asyncHandler(updateCurrentSessionProfile)
);

// Allow a verified, newly-created account to choose its seller workspace once.
router.post("/role", asyncHandler(async (req, res) => {
  const requestedRole = String(req.body?.role || "").trim();
  const allowedRoles = [ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR];
  if (!allowedRoles.includes(requestedRole)) {
    throw new AppError("Choose a valid account type.", 400, "PROFILE_ROLE_INVALID");
  }
  const profile = req.auth.profile;
  if (requestedRole === profile.default_role) {
    return res.json({ success: true, data: { role: profile.default_role } });
  }
  if (profile.default_role !== ROLES.CUSTOMER || !(profile.phone_verified || profile.email_verified)) {
    throw new AppError("Account type can only be selected during verified signup.", 403, "PROFILE_ROLE_CHANGE_FORBIDDEN");
  }

  const changed = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `update profiles set default_role=$2, updated_at=now()
       where id=$1 and default_role=$3
         and (phone_verified=true or email_verified=true)
         and deleted_at is null and coalesce(is_active,true)=true
       returning id`,
      [profile.id, requestedRole, ROLES.CUSTOMER],
    );
    if (!rows[0]) throw new AppError("Account type is locked and cannot be changed.", 403, "PROFILE_ROLE_LOCKED");
    await client.query("delete from user_roles where user_id=$1", [profile.id]);
    await client.query(
      `insert into user_roles (user_id, role_id)
       select $1,id from roles where key=$2
       on conflict (user_id,role_id) do nothing`,
      [profile.id, requestedRole],
    );
    return requestedRole;
  });
  res.json({ success: true, data: { role: changed } });
}));

export default router;
