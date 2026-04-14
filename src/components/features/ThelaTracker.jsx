import { useEffect, useMemo, useState } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import { Bell, BellOff, MapPin, Route, ShieldCheck } from "lucide-react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const ALERT_KEY = "blipout_demo_vendor_alerts";

const VENDOR_ROUTES = [
  {
    id: "vendor-1",
    name: "Raju Sabziwala",
    emoji: "RS",
    selling: "Tomatoes, onions, coriander",
    freshness: "Confirmed here 12 min ago",
    confirmer: "A-504",
    price: "₹28/kg",
    color: "#2ECC71",
    route: [
      [13.6287, 79.4192],
      [13.6305, 79.4214],
      [13.6321, 79.4236],
      [13.6334, 79.4254],
    ],
  },
  {
    id: "vendor-2",
    name: "Mango Cart",
    emoji: "MC",
    selling: "Mangoes, bananas, muskmelon",
    freshness: "Seen just now",
    confirmer: "C-103",
    price: "₹85/dozen",
    color: "#F39C12",
    route: [
      [13.6246, 79.4176],
      [13.6261, 79.4198],
      [13.6282, 79.4212],
      [13.6304, 79.4231],
    ],
  },
  {
    id: "vendor-3",
    name: "Chaat Express",
    emoji: "CE",
    selling: "Pani puri, chaat, samosa",
    freshness: "Confirmed 8 min ago",
    confirmer: "B-201",
    price: "₹40/plate",
    color: "#E74C3C",
    route: [
      [13.6318, 79.4149],
      [13.6328, 79.4175],
      [13.6342, 79.4201],
      [13.6351, 79.4228],
    ],
  },
];

function readAlerts() {
  try {
    return JSON.parse(localStorage.getItem(ALERT_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeAlerts(nextAlerts) {
  try {
    localStorage.setItem(ALERT_KEY, JSON.stringify(nextAlerts));
  } catch {
    // Ignore storage quota failures in demo mode.
  }
}

function interpolate(route, progress) {
  if (!route?.length) return [13.6287, 79.4192];
  if (route.length === 1) return route[0];
  const scaled = progress * (route.length - 1);
  const index = Math.min(route.length - 2, Math.floor(scaled));
  const localProgress = scaled - index;
  const [startLat, startLng] = route[index];
  const [endLat, endLng] = route[index + 1];
  return [
    startLat + (endLat - startLat) * localProgress,
    startLng + (endLng - startLng) * localProgress,
  ];
}

export default function ThelaTracker() {
  const [tick, setTick] = useState(0);
  const [alerts, setAlerts] = useState(() => readAlerts());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTick((value) => (value + 1) % 90);
    }, 3000);
    return () => window.clearInterval(interval);
  }, []);

  const vendors = useMemo(() => {
    const progress = tick / 90;
    return VENDOR_ROUTES.map((vendor, index) => ({
      ...vendor,
      position: interpolate(vendor.route, (progress + index * 0.18) % 1),
    }));
  }, [tick]);

  const handleToggleAlert = (vendorId) => {
    const next = { ...alerts, [vendorId]: !alerts[vendorId] };
    setAlerts(next);
    writeAlerts(next);
  };

  return (
    <section className="rounded-[28px] border border-[#1e1633]/8 bg-[linear-gradient(180deg,#ffffff_0%,#f4f1ff_100%)] p-4 shadow-[0_18px_45px_rgba(30,22,51,0.08)] sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <motion.div
              className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#3498DB]"
              animate={{ y: [0, -3, 0] }}
              transition={{ repeat: Infinity, duration: 1.8 }}
            >
              <Route size={18} />
            </motion.div>
            <h2 className="text-base font-bold tracking-tight text-[#1e1633]">
              Thela Tracker
            </h2>
          </div>
          <p className="mt-1 text-sm text-[#6f7291]">
            Live mobile vendors around your block, refreshed like a local colony feed.
          </p>
        </div>
        <div className="rounded-full bg-[#eef3ff] px-3 py-1 text-xs font-semibold text-[#3498db]">
          Live map
        </div>
      </div>

      <div className="overflow-hidden rounded-[24px] border border-[#d8d3ff] bg-white">
        <div className="h-64 w-full">
          <MapContainer
            center={[13.6304, 79.4212]}
            zoom={14}
            scrollWheelZoom={false}
            zoomControl={false}
            attributionControl={false}
            dragging={false}
            doubleClickZoom={false}
            touchZoom={false}
            zoomAnimation={false}
            fadeAnimation={false}
            markerZoomAnimation={false}
            className="h-full w-full"
          >
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {vendors.map((vendor) => (
              <CircleMarker
                key={vendor.id}
                center={vendor.position}
                radius={9}
                pathOptions={{
                  color: vendor.color,
                  fillColor: vendor.color,
                  fillOpacity: 0.78,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="min-w-[180px] text-sm">
                    <div className="mb-1 font-semibold text-[#1e1633]">
                      {vendor.name}
                    </div>
                    <p className="text-xs text-[#6f7291]">{vendor.selling}</p>
                    <p className="mt-1 text-xs text-[#6c5ce7]">{vendor.price}</p>
                    <p className="mt-2 flex items-center gap-1 text-xs text-gray-500">
                      <ShieldCheck size={11} className="text-[#6c5ce7]" />
                      {vendor.freshness} by {vendor.confirmer}
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {vendors.map((vendor) => {
          const enabled = Boolean(alerts[vendor.id]);
          return (
            <div
              key={vendor.id}
              className="rounded-[22px] border border-[#d8d3ff] bg-white px-4 py-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[linear-gradient(180deg,#f7f5ff_0%,#ece8ff_100%)] text-xs font-semibold tracking-[0.12em] text-[#6C5CE7] shadow-sm">
                    {String(vendor.emoji || "BL").slice(0, 2).toUpperCase()}
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-[#1e1633]">
                    {vendor.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#6f7291]">{vendor.selling}</p>
                  <p className="mt-2 text-[11px] font-medium text-[#8b84b3]">
                    Verified by {vendor.confirmer}
                  </p>
                </div>
                <button
                  onClick={() => handleToggleAlert(vendor.id)}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    enabled
                      ? "bg-[#6c5ce7] text-white"
                      : "bg-[#f3efff] text-[#6c5ce7]"
                  }`}
                  aria-label={enabled ? "Disable vendor alert" : "Enable vendor alert"}
                >
                  {enabled ? <Bell size={15} /> : <BellOff size={15} />}
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="inline-flex items-center text-[#6f7291]">
                  <MapPin size={12} className="mr-1" />
                  {vendor.freshness}
                </span>
                <span className="font-semibold text-[#1e1633]">{vendor.price}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
