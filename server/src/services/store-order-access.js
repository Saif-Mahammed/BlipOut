import { AppError } from "../utils/app-error.js";

export const ACTIVE_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "accepted",
  "preparing",
  "ready_for_pickup",
  "store_handoff",
  "out_for_delivery",
  "disputed",
];

export const ORDER_REQUIRED_MSG =
  "Calling and messaging are available only while you have an active, paid order with this store.";

export const STORE_CONTACT_ORDER_SQL = `o.deleted_at is null
  and o.delivered_at is null
  and o.payment_status = 'paid'
  and o.status in ('pending', 'confirmed', 'accepted', 'preparing', 'ready_for_pickup', 'store_handoff', 'out_for_delivery', 'disputed')`;

export async function assertStoreContactOrder(queryFn, { customerId, storeId }) {
  const order = await findEligibleStoreOrder(queryFn, { customerId, storeId });
  if (!order) throw new AppError(ORDER_REQUIRED_MSG, 403, "STORE_ORDER_REQUIRED");
  return order;
}

/**
 * Finds the most recent active, paid, undelivered order
 * between a customer and a store (matched by storeId or storeOwnerId).
 * Completed orders and unpaid/abandoned checkouts never qualify.
 */
export async function findEligibleStoreOrder(
  queryFn,
  { customerId, storeId = null, storeOwnerId = null },
) {
  if (!customerId || (!storeId && !storeOwnerId)) return null;
  const { rows } = await queryFn(
    `select o.id, o.status, o.payment_status, o.store_id, o.order_number
       from orders o
       join stores s on s.id = o.store_id
      where o.user_id = $1
        and ($2::uuid is null or o.store_id = $2)
        and ($3::uuid is null or s.owner_user_id = $3)
        and s.deleted_at is null
        and ${STORE_CONTACT_ORDER_SQL}
      order by o.created_at desc
      limit 1`,
    [customerId, storeId || null, storeOwnerId || null],
  );
  return rows[0] || null;
}

/**
 * Returns true if the customer has at least one active, paid store order,
 * active stop request (24h), or reservation (7d) with a street cart.
 */
export async function hasAnyEligibleOrderForCustomer(queryFn, customerId) {
  if (!customerId) return false;
  const { rows } = await queryFn(
    `select exists (
        select 1 from orders o
         where o.user_id = $1
           and ${STORE_CONTACT_ORDER_SQL}
      ) or exists (
        select 1 from thela_stop_requests
         where customer_user_id = $1
           and created_at > now() - interval '24 hours'
      ) or exists (
        select 1 from thela_reservations
         where customer_user_id = $1
           and (status = 'reserved' or created_at > now() - interval '7 days')
      ) as ok`,
    [customerId],
  );
  return Boolean(rows[0]?.ok);
}
