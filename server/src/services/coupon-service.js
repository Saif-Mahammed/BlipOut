import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export async function validateCoupon({ code, cartTotal, storeId, userId = null }) {
  return validateCouponWithExecutor(query, { code, cartTotal, storeId, userId });
}

export async function validateCouponById(client, { couponId, cartTotal, storeId, userId = null }) {
  if (!couponId) {
    return { valid: false, reason: "Coupon is required." };
  }
  return validateCouponWithExecutor(client.query.bind(client), {
    couponId,
    cartTotal,
    storeId,
    userId,
  });
}

async function validateCouponWithExecutor(execute, { code, couponId, cartTotal, storeId, userId = null }) {
  const normalizedCode = String(code || "").trim().toUpperCase();
  const total = Number(cartTotal || 0);

  if (!normalizedCode && !couponId) {
    throw new AppError("Coupon code is required.", 400, "COUPON_REQUIRED");
  }
  if (!Number.isFinite(total) || total <= 0) {
    throw new AppError("Cart total is required.", 400, "CART_TOTAL_REQUIRED");
  }

  const { rows } = await execute(
    `
      select *
      from coupons
      where ($1::uuid is not null and id=$1::uuid or $2::text is not null and upper(code)=upper($2))
        and is_active=true
        and now() >= valid_from
        and (valid_until is null or now() <= valid_until)
      limit 1
    `,
    [couponId || null, normalizedCode || null],
  );

  const coupon = rows[0];
  if (!coupon) {
    return { valid: false, reason: "Coupon is invalid or expired." };
  }

  if (Number(coupon.min_order_amount || 0) > total) {
    return {
      valid: false,
      reason: `Minimum order amount is Rs ${Number(coupon.min_order_amount).toFixed(0)}.`,
    };
  }

  if (coupon.max_uses != null && Number(coupon.uses_count || 0) >= Number(coupon.max_uses)) {
    return { valid: false, reason: "Coupon usage limit reached." };
  }

  if (coupon.applicable_to === "stores" && coupon.store_id && storeId && String(coupon.store_id) !== String(storeId)) {
    return { valid: false, reason: "Coupon is not valid for this store." };
  }

  if (coupon.applicable_to === "first_order" && userId) {
    const existing = await execute("select id from orders where user_id=$1 limit 1", [userId]);
    if (existing.rowCount) {
      return { valid: false, reason: "Coupon is only valid on your first order." };
    }
  }

  const discountAmount = roundMoney(
    coupon.discount_type === "percentage"
      ? Math.min(
          total,
          Number(coupon.max_discount_amount || total),
          total * (Number(coupon.discount_value) / 100),
        )
      : Math.min(total, Number(coupon.discount_value)),
  );

  return {
    valid: true,
    couponId: coupon.id,
    code: coupon.code,
    discountAmount,
    finalTotal: roundMoney(total - discountAmount),
  };
}

export async function recordCouponUse(client, couponId) {
  if (!couponId) return;
  await client.query("update coupons set uses_count=uses_count+1 where id=$1", [couponId]);
}
