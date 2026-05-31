import { FEATURE_FLAGS, ROLES } from "../config/constants.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function assertFeatureEnabled(flagKey, code) {
  const { rows } = await query(
    "select is_enabled from feature_flags where key = $1",
    [flagKey],
  );

  if (!rows[0]?.is_enabled) {
    throw new AppError("This feature is not enabled yet.", 404, code);
  }
}

function numberOrNull(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function textOrNull(value, maxLength = 120) {
  const text = String(value || "").trim();
  return text ? text.slice(0, maxLength) : null;
}

function booleanOrTrue(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() !== "false";
  return true;
}

export async function listFlashDeals() {
  await assertFeatureEnabled(FEATURE_FLAGS.FLASH_DEALS_ENABLED, "FLASH_DEALS_DISABLED");

  const { rows } = await query(
    `
      select
        fd.id,
        fd.title,
        fd.discount_percent,
        fd.starts_at,
        fd.ends_at,
        p.id as product_id,
        p.name as product_name,
        p.price,
        p.compare_price,
        p.image_url,
        p.stock_qty,
        s.id as store_id,
        s.business_name as store_name,
        s.locality_name
      from flash_deals fd
      join products p on p.id = fd.product_id and p.deleted_at is null
      join stores s on s.id = p.store_id and s.deleted_at is null
      where fd.is_active = true
        and fd.starts_at <= now()
        and fd.ends_at >= now()
        and p.is_active = true
        and s.is_active = true
      order by fd.ends_at asc
      limit 24
    `,
  );

  return rows;
}

export async function lookupProductByBarcode(code) {
  await assertFeatureEnabled(FEATURE_FLAGS.BARCODE_LOOKUP_ENABLED, "BARCODE_LOOKUP_DISABLED");
  const normalizedCode = String(code || "").trim().slice(0, 80);

  if (!normalizedCode) {
    throw new AppError("Barcode is required.", 400, "BARCODE_REQUIRED");
  }

  const { rows } = await query(
    `
      select
        p.id,
        p.name,
        p.sku,
        p.price,
        p.compare_price,
        p.stock_qty,
        p.unit,
        p.image_url,
        s.id as store_id,
        s.business_name as store_name,
        s.locality_name
      from products p
      join stores s on s.id = p.store_id and s.deleted_at is null
      where p.deleted_at is null
        and p.is_active = true
        and s.is_active = true
        and upper(coalesce(p.sku, '')) = upper($1)
      order by p.updated_at desc
      limit 10
    `,
    [normalizedCode],
  );

  return rows;
}

export async function listCouponsForAdmin() {
  await assertFeatureEnabled(FEATURE_FLAGS.COUPON_ADMIN_UI_ENABLED, "COUPON_ADMIN_DISABLED");
  const { rows } = await query("select * from coupons order by created_at desc limit 100");
  return rows;
}

export async function createCouponForAdmin(input) {
  await assertFeatureEnabled(FEATURE_FLAGS.COUPON_ADMIN_UI_ENABLED, "COUPON_ADMIN_DISABLED");
  const code = textOrNull(input.code, 40)?.toUpperCase();
  const discountType = textOrNull(input.discountType || input.discount_type, 20);
  const discountValue = numberOrNull(input.discountValue ?? input.discount_value);
  const minOrderAmount = numberOrNull(input.minOrderAmount ?? input.min_order_amount) ?? 0;
  const maxDiscountAmount = numberOrNull(input.maxDiscountAmount ?? input.max_discount_amount);
  const maxUses = numberOrNull(input.maxUses ?? input.max_uses);
  const applicableTo = textOrNull(input.applicableTo || input.applicable_to, 30) || "all";
  const storeId = textOrNull(input.storeId || input.store_id, 80);
  const isActive = input.isActive ?? input.is_active ?? true;

  if (!code || !["percentage", "fixed"].includes(discountType) || !discountValue || discountValue <= 0) {
    throw new AppError("Coupon code, type, and discount value are required.", 400, "INVALID_COUPON");
  }

  const { rows } = await query(
    `
      insert into coupons (
        code, discount_type, discount_value, min_order_amount, max_discount_amount, max_uses,
        valid_from, valid_until, applicable_to, store_id, is_active
      )
      values ($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz, now()),coalesce($8::timestamptz, now() + interval '30 days'),$9,$10,$11)
      returning *
    `,
    [
      code,
      discountType,
      discountValue,
      minOrderAmount,
      maxDiscountAmount,
      maxUses,
      input.validFrom || input.valid_from || null,
      input.validUntil || input.valid_until || null,
      applicableTo,
      storeId,
      booleanOrTrue(isActive),
    ],
  );

  return rows[0];
}

export async function getCustomerSpendingAnalytics(userId) {
  await assertFeatureEnabled(FEATURE_FLAGS.SPENDING_ANALYTICS_ENABLED, "SPENDING_ANALYTICS_DISABLED");
  const { rows } = await query(
    `
      with user_orders as (
        select store_id, grand_total
        from orders
        where user_id = $1
          and deleted_at is null
      ),
      totals as (
        select
          count(*)::int as order_count,
          coalesce(sum(grand_total), 0) as total_spent,
          coalesce(avg(grand_total), 0) as average_order_value
        from user_orders
      ),
      store_rollup as (
        select store_id, count(*)::int as order_count, coalesce(sum(grand_total), 0) as total_spent
        from user_orders
        group by store_id
        order by total_spent desc
        limit 5
      )
      select
        totals.order_count,
        totals.total_spent,
        totals.average_order_value,
        coalesce(
          json_agg(
            json_build_object(
              'storeId', s.id,
              'storeName', s.business_name,
              'orderCount', store_rollup.order_count,
              'totalSpent', store_rollup.total_spent
            )
            order by store_rollup.total_spent desc
          ) filter (where store_rollup.store_id is not null),
          '[]'::json
        ) as stores
      from totals
      left join store_rollup on true
      left join stores s on s.id = store_rollup.store_id
      group by totals.order_count, totals.total_spent, totals.average_order_value
    `,
    [userId],
  );

  return rows[0] || { order_count: 0, total_spent: 0, average_order_value: 0, stores: [] };
}

export async function getStoreAnalytics(actor, storeId) {
  await assertFeatureEnabled(FEATURE_FLAGS.STORE_ANALYTICS_ENABLED, "STORE_ANALYTICS_DISABLED");
  const storeResult = await query(
    "select id, owner_user_id, business_name from stores where id = $1 and deleted_at is null",
    [storeId],
  );

  if (!storeResult.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const store = storeResult.rows[0];
  if (actor.profile.default_role !== ROLES.ADMIN && String(store.owner_user_id) !== String(actor.profile.id)) {
    throw new AppError("You do not have access to this store.", 403, "STORE_FORBIDDEN");
  }

  const { rows } = await query(
    `
      select
        $1::uuid as store_id,
        count(*)::int as order_count,
        count(*) filter (where status = 'delivered')::int as delivered_orders,
        coalesce(sum(grand_total), 0) as gross_sales,
        coalesce(avg(grand_total), 0) as average_order_value
      from orders
      where store_id = $1
        and deleted_at is null
    `,
    [storeId],
  );

  return { ...rows[0], store_name: store.business_name };
}
