import { AppError } from "../utils/app-error.js";
import { assertAssignedDeliveryOrder } from "./delivery-partner-service.js";

const ACTIVE = ["ready_for_pickup", "store_handoff", "out_for_delivery"];
const coordinate = (value) => value == null || value === "" ? null : Number(value);

export async function recordDeliveryLocation(client, { actor, orderId, latitude, longitude, clear = false }) {
  if (actor.profile.default_role !== "local_mobility_provider") throw new AppError("Only the assigned rider can share location.", 403, "DELIVERY_LOCATION_FORBIDDEN");
  const order = await assertAssignedDeliveryOrder(client, { userId: actor.profile.id, orderId, lock: true });
  if (!clear && (!ACTIVE.includes(order.status) || order.payment_status !== "paid")) throw new AppError("Location sharing is available only for an active assigned delivery.", 409, "DELIVERY_LOCATION_INACTIVE");
  const lat = coordinate(latitude), lng = coordinate(longitude);
  if (!clear && (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180)) throw new AppError("A valid GPS location is required.", 400, "DELIVERY_LOCATION_INVALID");
  const { rows } = await client.query(
    "update delivery_partners set last_latitude=$2,last_longitude=$3,last_location_at=case when $2::numeric is null then null else now() end,updated_at=now() where id=$1 returning last_location_at",
    [order.delivery_partner_id, clear ? null : lat, clear ? null : lng],
  );
  return { sharing: !clear, updated_at: rows[0].last_location_at };
}

export async function getDeliveryTracking(client, { actor, orderId }) {
  const { rows } = await client.query(
    `select o.id,o.user_id,o.store_id,o.status,o.fulfillment_type,o.created_at,s.owner_user_id,
       s.business_name,s.latitude as pickup_lat,s.longitude as pickup_lng,s.address_line_1,
       a.latitude as dropoff_lat,a.longitude as dropoff_lng,
       concat_ws(', ',a.address_line_1,a.address_line_2,a.locality,a.city,a.pincode) as dropoff_address,
       dp.user_id as rider_user_id,dp.store_id as rider_store_id,dp.status as rider_status,dp.last_latitude,dp.last_longitude,dp.last_location_at,p.full_name as rider_name,
       coalesce(p.is_active,true) and p.deleted_at is null as rider_active,
       exists(select 1 from blocklist_entries b where b.entity_type='DELIVERY_PARTNER' and b.entity_id=dp.id and b.is_active=true) as rider_blocked
     from orders o join stores s on s.id=o.store_id
     left join user_addresses a on a.id=o.address_id
     left join delivery_partners dp on dp.id=o.delivery_partner_id
     left join profiles p on p.id=dp.user_id
     where o.id=$1 and o.deleted_at is null and s.deleted_at is null`, [orderId],
  );
  const order = rows[0];
  const role = actor.profile.default_role, userId = String(actor.profile.id);
  if (!order || !(role === "admin" || (role === "customer" && String(order.user_id) === userId)
    || (role === "store_owner" && String(order.owner_user_id) === userId)
    || (role === "local_mobility_provider" && String(order.rider_user_id) === userId))) {
    throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  }
  const active = order.fulfillment_type === "store_delivery" && ACTIVE.includes(order.status) && order.rider_status === "approved"
    && order.rider_active && !order.rider_blocked && (!order.rider_store_id || order.rider_store_id === order.store_id);
  const age = order.last_location_at ? Date.now() - new Date(order.last_location_at).getTime() : Infinity;
  const fresh = active && age >= 0 && age <= 90000 && new Date(order.last_location_at) >= new Date(order.created_at)
    && coordinate(order.last_latitude) !== null && coordinate(order.last_longitude) !== null;
  return {
    id: order.id, status: order.status, fulfillment_type: order.fulfillment_type,
    pickup: { lat: coordinate(order.pickup_lat), lng: coordinate(order.pickup_lng), label: order.business_name, address: order.address_line_1 },
    dropoff: { lat: coordinate(order.dropoff_lat), lng: coordinate(order.dropoff_lng), label: "Customer", address: order.dropoff_address },
    rider_assigned: Boolean(order.rider_user_id), rider_name: order.rider_name || null,
    tracking_available: fresh, location_status: fresh ? "sharing" : !active ? "inactive" : order.last_location_at ? "stale" : "not_shared",
    rider: fresh ? { lat: coordinate(order.last_latitude), lng: coordinate(order.last_longitude), updated_at: order.last_location_at } : null,
  };
}
