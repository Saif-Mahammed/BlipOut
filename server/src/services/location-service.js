import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";
import { getConfigBoolean } from "./platform-config-service.js";

function distanceKm(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const deltaLat = toRad(Number(b.lat) - Number(a.lat));
  const deltaLng = toRad(Number(b.lng) - Number(a.lng));
  const lat1 = toRad(Number(a.lat));
  const lat2 = toRad(Number(b.lat));
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export async function getApprovedLocations() {
  const { rows } = await query(
    "select * from approved_locations order by active desc, city asc",
  );
  return rows;
}

export async function isLocationApproved(lat, lng) {
  if (!(await getConfigBoolean("location_access_control_enabled", true))) {
    return true;
  }
  const { rows } = await query(
    "select * from approved_locations where active = true",
  );
  return rows.some((location) =>
    distanceKm(
      { lat: Number(location.center_lat), lng: Number(location.center_lng) },
      { lat: Number(lat), lng: Number(lng) },
    ) <= Number(location.radius_km),
  );
}

export async function hasLocationOverride(entityType, entityId) {
  const { rows } = await query(
    "select id from location_overrides where entity_type = $1 and entity_id = $2 limit 1",
    [entityType, entityId],
  );
  return Boolean(rows.length);
}

export async function assertLocationAllowed({ entityType = "USER", entityId, lat, lng }) {
  if (await hasLocationOverride(entityType, entityId)) return;
  if (lat == null || lng == null) return;
  if (!(await isLocationApproved(lat, lng))) {
    throw new AppError(
      "BlipOut hasn't launched in your area yet. We're coming soon! Join the waitlist.",
      403,
      "LOCATION_NOT_APPROVED",
    );
  }
}
