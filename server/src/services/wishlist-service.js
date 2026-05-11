import { FEATURE_FLAGS } from "../config/constants.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function assertWishlistEnabled() {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [
    FEATURE_FLAGS.WISHLIST_ENABLED,
  ]);
  if (!rows[0]?.is_enabled) {
    throw new AppError("Wishlist is not enabled yet.", 404, "WISHLIST_DISABLED");
  }
}

export async function listWishlistItems(userId) {
  await assertWishlistEnabled();
  const { rows } = await query(
    `
      select
        w.id,
        w.added_at,
        p.id as product_id,
        p.name,
        p.price,
        p.compare_price,
        p.image_url,
        p.stock_qty,
        p.unit,
        s.id as store_id,
        s.business_name as store_name
      from wishlists w
      join products p on p.id = w.product_id and p.deleted_at is null
      left join stores s on s.id = w.store_id
      where w.user_id = $1
      order by w.added_at desc
    `,
    [userId],
  );
  return rows;
}

export async function saveWishlistItem(userId, productId) {
  await assertWishlistEnabled();
  const productResult = await query(
    "select id, store_id from products where id=$1 and deleted_at is null",
    [productId],
  );
  if (!productResult.rowCount) {
    throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  }
  const product = productResult.rows[0];
  const { rows } = await query(
    `
      insert into wishlists (user_id, product_id, store_id)
      values ($1,$2,$3)
      on conflict (user_id, product_id)
      do update set added_at = now(), store_id = excluded.store_id
      returning *
    `,
    [userId, product.id, product.store_id],
  );
  return rows[0];
}

export async function removeWishlistItem(userId, productId) {
  await assertWishlistEnabled();
  await query("delete from wishlists where user_id=$1 and product_id=$2", [userId, productId]);
  return { productId };
}
