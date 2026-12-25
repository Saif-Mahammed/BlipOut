import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, MapPin } from "lucide-react";
import { hasMapsAuthFailed, loadMaps, MAPS_AUTH_FAILED_EVENT } from "@/lib/maps";
import { api } from "@/lib/api";
import useLoad from "@/lib/useLoad";
import { ErrorState } from "@/components/Primitives";

const valid = (point) =>
  point?.lat != null &&
  point?.lng != null &&
  Number.isFinite(Number(point.lat)) &&
  Number.isFinite(Number(point.lng));

const directions = (point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    valid(point) ? `${point.lat},${point.lng}` : point.address || point.label,
  )}&travelmode=driving`;

function LeafletDeliveryMap({ pickup, dropoff, rider }) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const groupRef = useRef(null);
  const riderMarkerRef = useRef(null);

  useEffect(() => {
    const points = [pickup, dropoff, rider].filter(valid);
    if (!element.current || !points.length) return undefined;

    const map = L.map(element.current, {
      center: [Number(points[0].lat), Number(points[0].lng)],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;

    let switchedToOsm = false;
    const primaryTiles = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      subdomains: "abcd",
    });
    primaryTiles.on("tileerror", () => {
      if (switchedToOsm || !mapRef.current) return;
      switchedToOsm = true;
      mapRef.current.removeLayer(primaryTiles);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(mapRef.current);
    });
    primaryTiles.addTo(map);

    const group = L.layerGroup().addTo(map);
    groupRef.current = group;

    const makePin = (label, bg) =>
      L.divIcon({
        className: "",
        html: `<div style="display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#FFFFFF;font-weight:700;font-size:12px;border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(42,37,32,0.3);">${label}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

    const routePts = [];
    if (valid(pickup)) {
      const p = [Number(pickup.lat), Number(pickup.lng)];
      L.marker(p, { icon: makePin("P", "#22252A"), title: "Pickup" }).addTo(group);
      routePts.push(p);
    }
    if (valid(dropoff)) {
      const d = [Number(dropoff.lat), Number(dropoff.lng)];
      L.marker(d, { icon: makePin("D", "#E59500"), title: "Destination" }).addTo(group);
      routePts.push(d);
    }
    if (routePts.length === 2) {
      L.polyline(routePts, { color: "#E59500", weight: 3, dashArray: "6 6", opacity: 0.85 }).addTo(group);
      map.fitBounds(L.latLngBounds(routePts), { padding: [48, 48], maxZoom: 16 });
    } else if (routePts.length === 1) {
      map.setView(routePts[0], 15);
    }

    const fixSize = () => { if (mapRef.current) mapRef.current.invalidateSize(); };
    const t = window.setTimeout(fixSize, 150);
    let ro;
    if (typeof ResizeObserver !== "undefined" && element.current) {
      ro = new ResizeObserver(fixSize);
      ro.observe(element.current);
    }

    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
      riderMarkerRef.current = null;
      groupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!valid(rider)) {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }
      return;
    }
    const pos = [Number(rider.lat), Number(rider.lng)];
    if (riderMarkerRef.current) {
      riderMarkerRef.current.setLatLng(pos);
    } else {
      const icon = L.divIcon({
        className: "",
        html: `<div style="display:grid;place-items:center;width:30px;height:30px;border-radius:9999px;background:#E59500;color:#FFFFFF;font-weight:700;font-size:12px;border:3px solid #FFFFFF;box-shadow:0 3px 12px rgba(229, 149, 0,0.45);">R</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      riderMarkerRef.current = L.marker(pos, { icon, title: "Rider" }).addTo(map);
    }
  }, [rider]);

  return <div ref={element} className="h-full w-full z-0" aria-label="Delivery pickup, destination and rider street map" />;
}

export function DeliveryMap({ tracking }) {
  const element = useRef(null);
  const map = useRef(null);
  const rider = useRef(null);
  const [useLeaflet, setUseLeaflet] = useState(() => hasMapsAuthFailed());
  const [loading, setLoading] = useState(true);
  const pickup = tracking?.pickup;
  const dropoff = tracking?.dropoff;
  const hasPins = valid(pickup) || valid(dropoff) || valid(tracking?.rider);

  useEffect(() => {
    const onAuthFailed = () => setUseLeaflet(true);
    window.addEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
    return () => window.removeEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
  }, []);

  useEffect(() => {
    if (useLeaflet) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    const markers = [];
    const points = [{ ...pickup, label: "P" }, { ...dropoff, label: "D" }].filter(valid);
    setLoading(true);
    if (!points.length) {
      setLoading(false);
      return undefined;
    }
    loadMaps()
      .then((g) => {
        if (!active || !element.current) return;
        map.current = new g.maps.Map(element.current, {
          center: { lat: Number(points[0].lat), lng: Number(points[0].lng) },
          zoom: 15,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        });
        const bounds = new g.maps.LatLngBounds();
        points.forEach((point) => {
          const pos = { lat: Number(point.lat), lng: Number(point.lng) };
          markers.push(new g.maps.Marker({ map: map.current, position: pos, label: point.label }));
          bounds.extend(pos);
        });
        if (points.length > 1) map.current.fitBounds(bounds, 48);
        rider.current = new g.maps.Marker({
          map: map.current,
          label: "R",
          visible: false,
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 12, fillColor: "#E59500", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 3 },
        });
        if (valid(tracking?.rider)) {
          rider.current.setPosition({ lat: Number(tracking.rider.lat), lng: Number(tracking.rider.lng) });
          rider.current.setVisible(true);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setUseLeaflet(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
      markers.forEach((marker) => marker.setMap(null));
      rider.current?.setMap(null);
      rider.current = null;
      map.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useLeaflet, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng]);

  useEffect(() => {
    if (rider.current) {
      rider.current.setVisible(valid(tracking?.rider));
      if (valid(tracking?.rider)) {
        rider.current.setPosition({ lat: Number(tracking.rider.lat), lng: Number(tracking.rider.lng) });
      }
    }
  }, [tracking?.rider]);

  return (
    <section data-testid="delivery-map" className="overflow-hidden rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
      <div className="relative h-72 bg-[#E8ECEB] sm:h-80">
        {!hasPins ? (
          <p role="status" className="absolute inset-0 grid place-content-center bg-[#E8ECEB] p-6 text-center text-sm text-[#4E5659]">
            No map pin has been saved for this delivery.
          </p>
        ) : useLeaflet ? (
          <LeafletDeliveryMap pickup={pickup} dropoff={dropoff} rider={tracking?.rider} />
        ) : (
          <>
            <div ref={element} className="h-full w-full" aria-label="Delivery pickup, destination and rider map" />
            {loading && (
              <p role="status" className="absolute inset-0 grid place-content-center bg-[#E8ECEB] p-6 text-center text-sm text-[#4E5659]">
                Loading delivery map…
              </p>
            )}
          </>
        )}
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm font-semibold text-[#22252A]">
          <MapPin className="mr-1 inline h-4 w-4 text-[#E59500]" />P: Pickup · D: Destination · R: Rider
        </p>
        {tracking?.rider_assigned && (
          <p className="text-sm text-[#4E5659]">
            {tracking.tracking_available
              ? `${tracking.rider_name || "Rider"} · Location updated ${new Date(tracking.rider.updated_at).toLocaleTimeString()}`
              : tracking.location_status === "stale"
                ? "Rider location is out of date. Waiting for a fresh GPS update."
                : "Waiting for the rider to share live location."}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {[pickup, dropoff].map(
            (point, index) =>
              point &&
              (valid(point) || point.address) && (
                <a
                  key={index}
                  href={directions(point)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FDF3DC] px-4 text-sm font-semibold text-[#E59500] hover:bg-[#F9E5B5]"
                >
                  <Navigation className="h-4 w-4" />
                  {index ? "Navigate to customer" : "Navigate to pickup"}
                </a>
              ),
          )}
        </div>
      </div>
    </section>
  );
}

export default function OrderDeliveryMap({ orderId }) {
  const tracking = useLoad(() => api.orderTracking(orderId), [orderId], Boolean(orderId), 10000);
  if (tracking.error) return <ErrorState message={tracking.error} onRetry={tracking.reload} />;
  if (!tracking.data) return <p className="p-4 text-sm text-[#4E5659]">Loading delivery location…</p>;
  return <DeliveryMap tracking={tracking.data} />;
}
