import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";

async function assertCartEnabled(client) {
  const config = await loadBusinessConfig(client);
  if (!config.featureFlags[FEATURE_FLAGS.DATABASE_CART_ENABLED]) {
    throw new AppError("Database cart persistence is not enabled.", 409, "DATABASE_CART_DISABLED");
  }
}

async function getOrCreateCart(client, userId) {
  const existing = await client.query(
    "select * from user_carts where user_id = $1 and status = 'active' limit 1",
    [userId],
  );
  if (existing.rowCount) return existing.rows[0];

  const created = await client.query(
    "insert into user_carts (user_id) values ($1) returning *",
    [userId],
  );
  return created.rows[0];
}

export async function getActiveCart(client, { actor }) {
  const config = await loadBusinessConfig(client);
  if (!config.featureFlags[FEATURE_FLAGS.DATABASE_CART_ENABLED]) {
    return { enabled: false, cart: null, items: [] };
  }
  const cart = await getOrCreateCart(client, actor.profile.id);
  const items = await client.query(
    `
      select uci.*, p.name as product_name, p.image_url, s.business_name as store_name
      from user_cart_items uci
      left join products p on p.id = uci.product_id
      left join stores s on s.id = uci.store_id
      where uci.cart_id = $1
      order by uci.created_at asc
    `,
    [cart.id],
  );

  return { enabled: true, cart, items: items.rows };
}

export async function replaceActiveCart(client, { actor, items = [] }) {
  await assertCartEnabled(client);
  const cart = await getOrCreateCart(client, actor.profile.id);

  const productIds = [...new Set(items.map((item) => item.productId).filter(Boolean))].sort();
  const products = productIds.length
    ? await client.query(
      `
        select p.id, p.name, p.stock_qty, p.store_id
        from products p
        join stores s on s.id = p.store_id and s.deleted_at is null
        where p.id = any($1::uuid[])
          and p.deleted_at is null
          and p.is_active = true
        order by p.id
        for update of p
      `,
      [productIds],
    )
    : { rows: [] };
  const productById = new Map(products.rows.map((product) => [product.id, product]));

  for (const item of items) {
    const quantity = Number(item.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new AppError("Cart quantity must be a positive whole number.", 400, "CART_QUANTITY_INVALID");
    }
    if (!item.productId) continue;

    const product = productById.get(item.productId);
    if (!product) {
      throw new AppError("This product is no longer available.", 409, "PRODUCT_UNAVAILABLE");
    }
    const available = Number(product.stock_qty || 0);
    if (quantity > available) {
      throw new AppError(
        `${product.name} has only ${available} available.`,
        409,
        "OUT_OF_STOCK",
        { productId: product.id, available },
      );
    }
    if (item.storeId && item.storeId !== product.store_id) {
      throw new AppError("The product does not belong to the selected store.", 400, "CART_STORE_MISMATCH");
    }
  }

  await client.query("delete from user_cart_items where cart_id = $1", [cart.id]);

  for (const item of items) {
    await client.query(
      `
        insert into user_cart_items (
          cart_id, product_id, store_id, quantity, unit_price_snapshot, metadata_json
        )
        values ($1,$2,$3,$4,$5,$6::jsonb)
        on conflict (cart_id, product_id)
        do update set quantity = excluded.quantity,
                      unit_price_snapshot = excluded.unit_price_snapshot,
                      metadata_json = excluded.metadata_json,
                      updated_at = now()
      `,
      [
        cart.id,
        item.productId || null,
        item.storeId || null,
        Number(item.quantity ?? 1),
        Number(item.unitPrice || item.price || 0),
        JSON.stringify(item.metadata || {}),
      ],
    );
  }

  await client.query("update user_carts set last_activity_at = now(), updated_at = now() where id = $1", [cart.id]);
  return getActiveCart(client, { actor });
}
