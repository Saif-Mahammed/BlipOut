import { withTransaction } from "../db/transaction.js";

export async function expireThelaReservations(client, {
  thelaUserId = null,
  itemId = null,
  customerUserId = null,
} = {}) {
  const { rows } = await client.query(
    `with expired as (
       update thela_reservations
          set status='expired', updated_at=now()
        where status='reserved'
          and expires_at <= now()
          and ($1::uuid is null or thela_user_id=$1)
          and ($2::uuid is null or thela_item_id=$2)
          and ($3::uuid is null or customer_user_id=$3)
        returning thela_item_id, quantity
     ), totals as (
       select thela_item_id, count(*)::int as reservation_count, sum(quantity)::int as quantity
         from expired
        group by thela_item_id
     )
     update thela_items item
        set stock_qty=item.stock_qty+totals.quantity, updated_at=now()
       from totals
      where item.id=totals.thela_item_id
      returning totals.reservation_count, totals.quantity`,
    [thelaUserId, itemId, customerUserId],
  );
  return rows.reduce((result, row) => ({
    reservations: result.reservations + Number(row.reservation_count || 0),
    quantity: result.quantity + Number(row.quantity || 0),
  }), { reservations: 0, quantity: 0 });
}

export function processExpiredThelaReservations() {
  return withTransaction((client) => expireThelaReservations(client));
}
