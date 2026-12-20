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
  "Place an order with this store to unlock calling and chat (stays open for 7 days after delivery).";

/**
 * Finds the most recent genuinely placed (paid or accepted/fulfilled) order
 * between a customer and a store (matched by storeId or storeOwnerId).
 * Unpaid abandoned checkouts (status='pending' & payment_status!='paid') do NOT qualify.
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
        and o.deleted_at is null
        and o.status not in ('cancelled', 'delivery_failed', 'returned')
        and (
          o.payment_status = 'paid'
          or o.status in ('confirmed', 'accepted', 'preparing', 'ready_for_pickup', 'store_handoff', 'out_for_delivery', 'delivered', 'disputed')
        )
        and (
          o.status in ('pending', 'confirmed', 'accepted', 'preparing', 'ready_for_pickup', 'store_handoff', 'out_for_delivery', 'disputed')
          or (o.status = 'delivered' and coalesce(o.delivered_at, o.updated_at) > now() - interval '7 days')
        )
      order by o.created_at desc
      limit 1`,
    [customerId, storeId || null, storeOwnerId || null],
  );
  return rows[0] || null;
}

/**
 * Returns true if the customer has at least one eligible placed store order,
 * active stop request (24h), or reservation (7d) with a street cart.
 */
export async function hasAnyEligibleOrderForCustomer(queryFn, customerId) {
  if (!customerId) return false;
  const { rows } = await queryFn(
    `select exists (
        select 1 from orders o
         where o.user_id = $1
           and o.deleted_at is null
           and o.status not in ('cancelled', 'delivery_failed', 'returned')
           and (
             o.payment_status = 'paid'
             or o.status in ('confirmed', 'accepted', 'preparing', 'ready_for_pickup', 'store_handoff', 'out_for_delivery', 'delivered', 'disputed')
           )
           and (
             o.status in ('pending', 'confirmed', 'accepted', 'preparing', 'ready_for_pickup', 'store_handoff', 'out_for_delivery', 'disputed')
             or (o.status = 'delivered' and coalesce(o.delivered_at, o.updated_at) > now() - interval '7 days')
           )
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
