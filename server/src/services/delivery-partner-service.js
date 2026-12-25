import { AppError } from "../utils/app-error.js";
import { paginationEnvelope, parsePagination } from "../utils/pagination.js";

export async function assertActiveDeliveryPartner(client, userId) {
  const { rows } = await client.query(
    `select dp.*, exists (
       select 1 from blocklist_entries b where b.entity_type='DELIVERY_PARTNER'
         and b.entity_id=dp.id and b.is_active=true
     ) as is_blocklisted
     from delivery_partners dp join profiles p on p.id=dp.user_id
     where dp.user_id=$1 and p.deleted_at is null and coalesce(p.is_active,true)=true`,
    [userId],
  );
  const partner = rows[0];
  if (!partner || partner.status !== "approved") {
    throw new AppError("Your delivery account is not active. Contact your store.", 403, "DELIVERY_PARTNER_NOT_APPROVED");
  }
  if (partner.is_blocklisted) throw new AppError("Your delivery account is blocked. Contact support.", 403, "BLOCKLISTED");
  return partner;
}

export async function assertAssignedDeliveryOrder(client, { userId, orderId, lock = false }) {
  const partner = await assertActiveDeliveryPartner(client, userId);
  const { rows } = await client.query(
    `select o.*, s.self_delivery_enabled, s.business_name as store_name,
            c.full_name as customer_name, c.phone as customer_phone, c.call_number as customer_call_number,
            jsonb_build_object('label',concat_ws(', ',a.address_line_1,a.address_line_2,a.locality,a.city,a.pincode),
              'lat',a.latitude,'lng',a.longitude) as delivery_location
       from orders o join stores s on s.id=o.store_id
       left join profiles c on c.id=o.user_id
       left join user_addresses a on a.id=o.address_id
      where o.id=$1 and o.delivery_partner_id=$2 and o.deleted_at is null and s.deleted_at is null
        and o.fulfillment_type='store_delivery' and ($3::uuid is null or o.store_id=$3)
      ${lock ? "for update of o" : ""}`,
    [orderId, partner.id, partner.store_id],
  );
  if (!rows[0]) throw new AppError("Order not found for this delivery partner.", 404, "ORDER_NOT_ASSIGNED");
  return rows[0];
}

export function deliveryOrderView(order) {
  const { id, order_number, user_id, store_id, delivery_partner_id, status, fulfillment_type,
    grand_total, created_at, delivered_at, store_name, customer_name, customer_phone,
    delivery_location, protection_state } = order;
  return { id, order_number, user_id, store_id, delivery_partner_id, status, fulfillment_type,
    grand_total, created_at, delivered_at, store_name, customer_name,
    customer_phone: ["delivered", "cancelled", "returned", "delivery_failed"].includes(status) ? null : customer_phone,
    customer_call_number: ["delivered", "cancelled", "returned", "delivery_failed"].includes(status) ? null : order.customer_call_number,
    delivery_location, protection_state };
}

export async function listAssignedDeliveries(client, { userId, filters = {} }) {
  const partner = await assertActiveDeliveryPartner(client, userId);
  const scope = filters.scope || "all";
  if (!["all", "assigned", "completed"].includes(scope)) {
    throw new AppError("Choose assigned or completed deliveries.", 400, "DELIVERY_SCOPE_INVALID");
  }
  const { page, limit, offset } = parsePagination(filters, { defaultLimit: 20, maxLimit: 50 });
  const terminal = ["delivered", "cancelled", "returned", "delivery_failed"];
  const where = `o.delivery_partner_id=$1 and o.deleted_at is null and s.deleted_at is null
    and o.fulfillment_type='store_delivery' and ($2::uuid is null or o.store_id=$2)
    and ($3='all' or ($3='assigned' and not(o.status=any($4::text[]))) or ($3='completed' and o.status=any($4::text[])))`;
  const params = [partner.id, partner.store_id, scope, terminal];
  const result = await client.query(
    `select o.*, s.business_name as store_name, c.full_name as customer_name, c.phone as customer_phone, c.call_number as customer_call_number,
       jsonb_build_object('label',concat_ws(', ',a.address_line_1,a.address_line_2,a.locality,a.city,a.pincode),
         'lat',a.latitude,'lng',a.longitude) as delivery_location
     from orders o join stores s on s.id=o.store_id
     left join profiles c on c.id=o.user_id left join user_addresses a on a.id=o.address_id
     where ${where}
     order by (o.status=any($4::text[])),o.created_at desc,o.id
     limit $5 offset $6`, [...params, limit, offset],
  );
  const count = await client.query(`select count(*)::int as total from orders o join stores s on s.id=o.store_id where ${where}`, params);
  return paginationEnvelope({ data: result.rows.map(deliveryOrderView), page, limit, total: Number(count.rows[0]?.total || 0) });
}

export async function startAssignedDelivery(client, { actor, orderId, note }) {
  const order = await assertAssignedDeliveryOrder(client, { userId: actor.profile.id, orderId, lock: true });
  if (order.status === "out_for_delivery" && order.protection_state === "OUT_FOR_DELIVERY") return deliveryOrderView(order);
  if (!["ready_for_pickup", "store_handoff"].includes(order.status)
    || !["SELLER_ACCEPTED", "OUT_FOR_DELIVERY"].includes(order.protection_state)
    || order.self_delivery_enabled !== true || order.payment_status !== "paid") {
    throw new AppError("The store must mark this paid delivery ready before pickup.", 409, "DELIVERY_NOT_READY");
  }
  const { rows } = await client.query(
    `update orders set status='out_for_delivery',protection_state='OUT_FOR_DELIVERY',
       dispatched_at=coalesce(dispatched_at,now()),updated_at=now()
     where id=$1 and delivery_partner_id=$2 returning *`, [order.id, order.delivery_partner_id],
  );
  await client.query(
    `insert into order_status_history(order_id,status,note,changed_by) values($1,'out_for_delivery',$2,$3)`,
    [order.id, note || "Assigned store rider started delivery.", actor.profile.id],
  );
  return deliveryOrderView({ ...order, ...rows[0] });
}

export async function autoAssignStoreDelivery(client, order) {
  const currentResult = await client.query(
    `select o.* from orders o join stores s on s.id=o.store_id
     where o.id=$1 and o.fulfillment_type='store_delivery' and o.delivery_partner_id is null
       and o.status in ('ready_for_pickup','store_handoff') and o.payment_status='paid'
       and o.protection_state in ('SELLER_ACCEPTED','OUT_FOR_DELIVERY') and o.delivered_at is null
       and o.deleted_at is null and s.deleted_at is null and s.self_delivery_enabled=true
     for update of o`, [order.id],
  );
  const current = currentResult.rows[0];
  if (!current) return null;
  const { rows } = await client.query(
    `select dp.id,dp.user_id from delivery_partners dp join profiles p on p.id=dp.user_id
     where dp.store_id=$1 and dp.status='approved' and dp.is_available=true
       and p.deleted_at is null and coalesce(p.is_active,true)=true
       and not exists(select 1 from blocklist_entries b where b.entity_type='DELIVERY_PARTNER' and b.entity_id=dp.id and b.is_active=true)
     order by (select count(*) from orders o where o.delivery_partner_id=dp.id and o.deleted_at is null
       and o.status not in ('delivered','cancelled','returned','delivery_failed')),dp.created_at,dp.id
     limit 1 for update of dp skip locked`, [current.store_id],
  );
  if (!rows[0]) return null;
  const updated = await client.query("update orders set delivery_partner_id=$2,updated_at=now() where id=$1 and delivery_partner_id is null returning id", [current.id, rows[0].id]);
  if (!updated.rows[0]) return null;
  await client.query(
    "insert into order_status_history(order_id,status,note,changed_by) values($1,$2,'Automatically assigned an available approved store rider.',null)",
    [current.id, current.status],
  );
  order.delivery_partner_id = rows[0].id;
  return rows[0];
}

export async function setDeliveryPartnerAvailability(client, { userId, isAvailable }) {
  if (typeof isAvailable !== "boolean") throw new AppError("Choose online or offline.", 400, "AVAILABILITY_REQUIRED");
  const partner = await assertActiveDeliveryPartner(client, userId);
  // Lock waiting orders before the rider row, matching the assignment lock order.
  const waiting = isAvailable && partner.store_id
    ? await client.query(
      `select * from orders where store_id=$1 and fulfillment_type='store_delivery'
       and status in ('ready_for_pickup','store_handoff') and payment_status='paid'
       and delivery_partner_id is null and deleted_at is null and delivered_at is null
       order by created_at,id limit 50 for update skip locked`, [partner.store_id],
    ) : { rows: [] };
  const updated = await client.query(
    "update delivery_partners set is_available=$2,updated_at=now() where id=$1 returning id,is_available",
    [partner.id, isAvailable],
  );
  const assignments = [];
  for (const order of waiting.rows) {
    const assigned = await autoAssignStoreDelivery(client, order);
    if (assigned) assignments.push({ orderId: order.id, orderNumber: order.order_number, storeId: order.store_id, userId: assigned.user_id });
  }
  return { partner: updated.rows[0], assignments };
}

export async function assignStoreDeliveryPartner(client, { actor, orderId, partnerId }) {
  const orderResult = await client.query(
    `select o.*,s.owner_user_id from orders o join stores s on s.id=o.store_id
     where o.id=$1 and o.deleted_at is null and s.deleted_at is null for update of o`, [orderId],
  );
  const order = orderResult.rows[0];
  if (!order) throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  if (actor.profile.default_role !== "admin" && (actor.profile.default_role !== "store_owner"
    || String(order.owner_user_id) !== String(actor.profile.id))) {
    throw new AppError("You do not own this store.", 403, "STORE_FORBIDDEN");
  }
  if (order.fulfillment_type !== "store_delivery" || !["confirmed", "preparing", "ready_for_pickup", "store_handoff"].includes(order.status)) {
    throw new AppError("Only an active store delivery awaiting pickup can be assigned.", 409, "DELIVERY_ASSIGNMENT_NOT_ALLOWED");
  }
  const partnerResult = await client.query(
    `select dp.id,dp.user_id,p.full_name from delivery_partners dp join profiles p on p.id=dp.user_id
     where dp.id=$1 and dp.store_id=$2 and dp.status='approved' and dp.is_available=true
       and p.deleted_at is null and coalesce(p.is_active,true)=true
       and not exists(select 1 from blocklist_entries b where b.entity_type='DELIVERY_PARTNER' and b.entity_id=dp.id and b.is_active=true)
     for update of dp`, [partnerId, order.store_id],
  );
  const partner = partnerResult.rows[0];
  if (!partner) throw new AppError("Choose an available, approved rider from this store.", 403, "PARTNER_STORE_MISMATCH");
  const updated = await client.query("update orders set delivery_partner_id=$2,updated_at=now() where id=$1 returning *", [orderId, partner.id]);
  return { order: updated.rows[0], partner };
}
