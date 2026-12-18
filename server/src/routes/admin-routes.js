import { Router } from "express";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAdmin } from "../middleware/require-admin.js";
import { resolveAdminOrderTicket } from "../controllers/order-ticket-controller.js";
import { validate } from "../middleware/validate.js";
import { auditLog } from "../middleware/audit-log.js";
import {
  createLocality,
  getBusinessConfiguration,
  getAdminOverview,
  getStats,
  getSummary,
  getStoreProducts,
  listAllStores,
  listLocalities,
  listPendingStores,
  listUsers,
  patchAppSettings,
  patchFeatureFlags,
  patchFeeConfigurations,
  patchTaxConfigurations,
  setStoreVisibility,
  updateStoreOnboarding,
  updateStoreKycVerification,
  getStoreKycDetails,
  listAdminOrderTickets,
} from "../controllers/admin-controller.js";
import { createAdminCoupon, listAdminCoupons } from "../controllers/marketing-controller.js";
import {
  createLocalitySchema,
  updateAppSettingsSchema,
  updateFeatureFlagsSchema,
  updateFeeConfigurationsSchema,
  updateStoreVisibilitySchema,
  updateTaxConfigurationsSchema,
} from "../validators/admin.js";
const router = Router();

router.use(requireAdmin);

router.get("/config", asyncHandler(getBusinessConfiguration));
router.get("/overview", asyncHandler(getAdminOverview));
router.get("/founder-summary", asyncHandler(async (_req, res) => {
  const [orderStats, thelaFeeStats, passStats, counts, recentOrders, recentReservations, recentPasses] = await Promise.all([
    query(`
      select
        coalesce(sum(grand_total) filter (where status != 'cancelled'), 0)::numeric as total_gmv,
        coalesce(sum(grand_total) filter (where status != 'cancelled' and created_at >= date_trunc('day', now())), 0)::numeric as gmv_today,
        coalesce(sum(coalesce(platform_fee, 0) + coalesce(convenience_fee, 0)) filter (where status != 'cancelled'), 0)::numeric as total_order_fees,
        coalesce(sum(coalesce(platform_fee, 0) + coalesce(convenience_fee, 0)) filter (where status != 'cancelled' and created_at >= date_trunc('day', now())), 0)::numeric as order_fees_today,
        coalesce(sum(grand_total) filter (where status != 'cancelled' and payment_method = 'razorpay'), 0)::numeric as razorpay_gmv,
        coalesce(sum(grand_total) filter (where status != 'cancelled' and payment_method = 'wallet'), 0)::numeric as wallet_gmv,
        count(*) filter (where created_at >= date_trunc('day', now()))::int as orders_today,
        count(*)::int as total_orders
      from orders
    `),
    query(`
      select
        coalesce(sum(reservation_fee_paise), 0)::numeric / 100 as total_res_fees,
        coalesce(sum(reservation_fee_paise) filter (where created_at >= date_trunc('day', now())), 0)::numeric / 100 as res_fees_today,
        count(*) filter (where created_at >= date_trunc('day', now()))::int as reservations_today,
        count(*)::int as total_reservations
      from thela_reservations
    `),
    query(`
      select
        coalesce(sum(amount_paise), 0)::numeric / 100 as total_pass_fees,
        coalesce(sum(amount_paise) filter (where created_at >= date_trunc('day', now())), 0)::numeric / 100 as pass_fees_today,
        count(*) filter (where expires_at > now())::int as active_passes,
        count(*)::int as total_passes
      from thela_daily_passes
    `),
    query(`
      select
        (select count(*)::int from profiles where deleted_at is null and default_role = 'customer') as total_customers,
        (select count(*)::int from stores where deleted_at is null and visibility_active = true) as active_stores,
        (select count(*)::int from profiles where deleted_at is null and default_role = 'thela_vendor' and is_broadcasting = true and broadcast_at > now() - interval '12 hours') as live_thelas,
        (select count(*)::int from disputes where status in ('open', 'opened', 'under_review')) as open_issues
    `),
    query(`
      select o.id, o.order_number as label, o.grand_total as amount, o.payment_method, o.created_at,
             coalesce(s.business_name, 'Store') as source_name
        from orders o
        left join stores s on s.id = o.store_id
       where o.status != 'cancelled'
       order by o.created_at desc
       limit 8
    `),
    query(`
      select tr.id, (tr.reservation_fee_paise::numeric / 100) as amount, tr.payment_method, tr.created_at,
             coalesce(ti.name, 'Cart Item') as item_name,
             coalesce(v.full_name, 'Street Cart') as thela_name
        from thela_reservations tr
        left join thela_items ti on ti.id = tr.thela_item_id
        left join profiles v on v.id = tr.thela_user_id
       order by tr.created_at desc
       limit 8
    `),
    query(`
      select dp.id, (dp.amount_paise::numeric / 100) as amount, dp.payment_method, dp.created_at,
             coalesce(v.full_name, 'Street Cart') as thela_name
        from thela_daily_passes dp
        left join profiles v on v.id = dp.thela_user_id
       order by dp.created_at desc
       limit 8
    `),
  ]);

  const o = orderStats.rows[0] || {};
  const r = thelaFeeStats.rows[0] || {};
  const p = passStats.rows[0] || {};
  const c = counts.rows[0] || {};

  const moneyTodayRupees = Number(o.order_fees_today || 0) + Number(r.res_fees_today || 0) + Number(p.pass_fees_today || 0);
  const totalMoneyRupees = Number(o.total_order_fees || 0) + Number(r.total_res_fees || 0) + Number(p.total_pass_fees || 0);

  const recentMoney = [
    ...recentPasses.rows.map((x) => ({
      id: `pass-${x.id}`,
      kind: "Daily Cart Pass",
      title: `${x.thela_name} paid ₹${Number(x.amount || 30)} to go live for 24 hours`,
      amountRupees: Number(x.amount || 30),
      method: x.payment_method || "razorpay",
      createdAt: x.created_at,
    })),
    ...recentReservations.rows.map((x) => ({
      id: `res-${x.id}`,
      kind: "Cart Reservation Fee",
      title: `${x.item_name} at ${x.thela_name}`,
      amountRupees: Number(x.amount || 1),
      method: x.payment_method || "razorpay",
      createdAt: x.created_at,
    })),
    ...recentOrders.rows.map((x) => ({
      id: `ord-${x.id}`,
      kind: "Shop Order",
      title: `Order #${x.label || ""} from ${x.source_name}`,
      amountRupees: Number(x.amount || 0),
      method: x.payment_method || "razorpay",
      createdAt: x.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 15);

  res.json({
    success: true,
    data: {
      moneyTodayRupees,
      totalMoneyRupees,
      breakdown: {
        thelaReservationFeesRupees: Number(r.total_res_fees || 0),
        thelaDailyPassesRupees: Number(p.total_pass_fees || 0),
        orderPlatformFeesRupees: Number(o.total_order_fees || 0),
      },
      grossSalesTodayRupees: Number(o.gmv_today || 0),
      totalGrossSalesRupees: Number(o.total_gmv || 0),
      razorpaySalesRupees: Number(o.razorpay_gmv || 0),
      walletSalesRupees: Number(o.wallet_gmv || 0),
      counts: {
        totalCustomers: Number(c.total_customers || 0),
        activeStores: Number(c.active_stores || 0),
        liveThelas: Number(c.live_thelas || 0),
        ordersToday: Number(o.orders_today || 0),
        totalOrders: Number(o.total_orders || 0),
        reservationsToday: Number(r.reservations_today || 0),
        totalReservations: Number(r.total_reservations || 0),
        activeDailyPasses: Number(p.active_passes || 0),
        openIssues: Number(c.open_issues || 0),
      },
      recentMoney,
    },
  });
}));
router.get("/tickets", asyncHandler(listAdminOrderTickets));
router.post("/tickets/:ticketId/resolve", asyncHandler(resolveAdminOrderTicket));
router.get("/stats", asyncHandler(getStats));
router.get("/users", asyncHandler(listUsers));
router.get("/stores/pending", asyncHandler(listPendingStores));
router.get("/stores", asyncHandler(listAllStores));
router.get("/stores/:storeId/kyc", auditLog("view_store_kyc"), asyncHandler(getStoreKycDetails));
router.get("/stores/:storeId/products", asyncHandler(getStoreProducts));
router.patch("/stores/:storeId/onboarding", auditLog("update_store_onboarding"), asyncHandler(updateStoreOnboarding));
router.patch("/stores/:storeId/kyc", auditLog("update_store_kyc"), asyncHandler(updateStoreKycVerification));
router.patch(
  "/feature-flags",
  validate({ body: updateFeatureFlagsSchema }),
  auditLog("update_feature_flags"),
  asyncHandler(patchFeatureFlags)
);
router.patch(
  "/settings",
  validate({ body: updateAppSettingsSchema }),
  auditLog("update_app_settings"),
  asyncHandler(patchAppSettings)
);
router.patch(
  "/fees",
  validate({ body: updateFeeConfigurationsSchema }),
  auditLog("update_fee_configurations"),
  asyncHandler(patchFeeConfigurations)
);
router.patch(
  "/taxes",
  validate({ body: updateTaxConfigurationsSchema }),
  auditLog("update_tax_configurations"),
  asyncHandler(patchTaxConfigurations)
);
router.get("/reports/summary", asyncHandler(getSummary));
router.get("/coupons", asyncHandler(listAdminCoupons));
router.post("/coupons", auditLog("create_coupon"), asyncHandler(createAdminCoupon));
router.get("/localities", asyncHandler(listLocalities));
router.post(
  "/localities",
  validate({ body: createLocalitySchema }),
  auditLog("create_locality"),
  asyncHandler(createLocality)
);
router.patch(
  "/stores/:storeId/visibility",
  validate({ body: updateStoreVisibilitySchema }),
  auditLog("set_store_visibility"),
  asyncHandler(setStoreVisibility)
);

export default router;
