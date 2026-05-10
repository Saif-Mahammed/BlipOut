import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

function parseLimit(value, fallback = 50) {
  const next = Number.parseInt(value, 10);
  return Number.isFinite(next) ? Math.min(Math.max(next, 1), 100) : fallback;
}

export async function createProductReservation(client, { actor, productId, input }) {
  const quantity = Number.parseInt(input.quantity, 10);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 10) {
    throw new AppError("Reservation quantity must be between 1 and 10.", 400, "RESERVATION_QUANTITY_INVALID");
  }

  const productResult = await client.query(
    `
      select p.*, s.business_name, s.owner_user_id
      from products p
      join stores s on s.id = p.store_id
      where p.id = $1
        and p.deleted_at is null
        and s.deleted_at is null
      for update of p
    `,
    [productId],
  );

  if (!productResult.rowCount) {
    throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  }

  const product = productResult.rows[0];
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const reservation = await client.query(
    `
      insert into product_reservations (
        product_id,
        store_id,
        user_id,
        quantity,
        status,
        expires_at,
        note
      )
      values ($1,$2,$3,$4,'pending',$5,$6)
      returning *
    `,
    [
      product.id,
      product.store_id,
      actor.profile.id,
      quantity,
      expiresAt,
      input.note || null,
    ],
  );

  return {
    reservation: reservation.rows[0],
    product: {
      id: product.id,
      name: product.name,
      storeId: product.store_id,
      storeName: product.business_name,
      currentStock: Number(product.stock_qty || 0),
    },
  };
}

export async function listReservations(client, { actor, filters = {} }) {
  const limit = parseLimit(filters.limit, 50);
  const viewerRole = actor.profile.default_role;
  const params = [actor.profile.id];
  let whereClause = "where pr.user_id = $1";

  if ([ROLES.STORE_OWNER, ROLES.THELA_VENDOR].includes(viewerRole)) {
    whereClause = "where s.owner_user_id = $1";
  } else if (viewerRole === ROLES.ADMIN) {
    whereClause = "where true";
    params.length = 0;
  }

  params.push(limit);
  const limitParam = params.length;

  const result = await client.query(
    `
      select
        pr.*,
        p.name as product_name,
        p.price as product_price,
        p.stock_qty as product_stock_qty,
        s.business_name as store_name,
        c.full_name as customer_name,
        c.phone as customer_phone
      from product_reservations pr
      join products p on p.id = pr.product_id
      join stores s on s.id = pr.store_id
      join profiles c on c.id = pr.user_id
      ${whereClause}
      order by pr.created_at desc
      limit $${limitParam}
    `,
    params,
  );

  return result.rows;
}
