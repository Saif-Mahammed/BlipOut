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
import { ROLES } from "../config/constants.js";

const router = Router();

router.get("/me", asyncHandler(getCurrentSessionProfile));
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
