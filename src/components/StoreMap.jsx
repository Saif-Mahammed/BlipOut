import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation } from "lucide-react";
import { getMapsKey, loadMaps } from "@/lib/maps";
import { directionsUrl, VendorBadge, OpenBadge, FavButton } from "@/components/Cards";
import { SpecialsStrip } from "@/components/Specials";

const GoogleMap = ({ center, stores, onPick, onFallback }) => {
  const el = useRef(null);
  useEffect(() => {
    let active = true;
    const mapObjects = [];
    loadMaps().then((g) => {
      if (!active || !el.current) return;
      const map = new g.maps.Map(el.current, { center, zoom: 13, disableDefaultUI: true, zoomControl: true, clickableIcons: false,
        styles: [{ stylers: [{ saturation: -60 }] }, { featureType: "poi", stylers: [{ visibility: "off" }] }] });
      mapObjects.push(new g.maps.Circle({ map, center, radius: 10000, strokeColor: "#1C1915", strokeOpacity: 0.3, strokeWeight: 1, fillColor: "#F09A2A", fillOpacity: 0.05 }));
      mapObjects.push(new g.maps.Marker({ map, position: center, icon: { path: g.maps.SymbolPath.CIRCLE, scale: 7, fillColor: "#1C1915", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } }));
      stores.filter((s) => s.lat != null && s.lng != null).forEach((s) => {
        const m = new g.maps.Marker({ map, position: { lat: s.lat, lng: s.lng }, title: s.name,
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 11, fillColor: s.vendorType === "thela" ? "#F09A2A" : "#1C1915", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        m.addListener("click", () => onPick(s));
        mapObjects.push(m);
        if (s.route?.length > 1) mapObjects.push(new g.maps.Polyline({ map, path: [...s.route, { lat: s.lat, lng: s.lng }], strokeColor: "#F09A2A", strokeOpacity: 0.85, strokeWeight: 3, icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 }, offset: "0", repeat: "12px" }] }));
      });
    }).catch(() => { if (active) onFallback?.(); });
    return () => { active = false; mapObjects.forEach((object) => object.setMap(null)); };
  }, [center, stores, onPick, onFallback]);
  return <div ref={el} className="h-full w-full" />;
};

const LeafletStreetMap = ({ center, stores, onPick }) => {
  const el = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!el.current) return undefined;
    const map = L.map(el.current, {
      center: [center.lat, center.lng],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      subdomains: "abcd",
    }).addTo(map);

    L.circle([center.lat, center.lng], {
      radius: 10000,
      color: "#4f46e5",
      weight: 1.5,
      opacity: 0.35,
      fillColor: "#4f46e5",
      fillOpacity: 0.04,
      dashArray: "6 6",
    }).addTo(map);

    const userIcon = L.divIcon({
      className: "",
      html: `<div style="width:16px;height:16px;border-radius:9999px;background:#0f172a;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.35);"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    L.marker([center.lat, center.lng], { icon: userIcon }).addTo(map);

    stores.filter((s) => s.lat != null && s.lng != null).forEach((s) => {
      const isThela = s.vendorType === "thela";
      const pinColor = isThela ? "#4f46e5" : "#0f172a";
      const badgeText = isThela ? "T" : "S";
      const markerIcon = L.divIcon({
        className: "",
        html: `<div style="position:relative;display:grid;place-items:center;width:32px;height:32px;border-radius:9999px;background:${pinColor};color:#fff;font-weight:700;font-size:12px;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.28);cursor:pointer;">${badgeText}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const marker = L.marker([s.lat, s.lng], { icon: markerIcon, title: s.name }).addTo(map);
      marker.on("click", () => onPick(s));

      if (s.route?.length > 1) {
        L.polyline([...s.route.map((p) => [p.lat, p.lng]), [s.lat, s.lng]], {
          color: "#4f46e5",
          weight: 3,
          opacity: 0.8,
          dashArray: "6 6",
        }).addTo(map);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [center.lat, center.lng, stores, onPick]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full z-0" />
      <span className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-card">
        10 km radius
      </span>
    </div>
  );
};

export default function StoreMap({ center, stores = [], onBrowse, mapProvider }) {
  const [picked, setPicked] = useState(null);
  const [useGoogle, setUseGoogle] = useState(false);
  const safeCenter = center?.lat != null && center?.lng != null ? center : { lat: 13.6288, lng: 79.4192 };
  const pinned = stores.filter((s) => s.lat != null).length;

  useEffect(() => {
    if (mapProvider === "leaflet") { setUseGoogle(false); return undefined; }
    let live = true;
    getMapsKey().then((k) => { if (live && k) setUseGoogle(true); }).catch(() => null);
    return () => { live = false; };
  }, [mapProvider]);

  return (
    <div data-testid="store-map" className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="h-[420px] sm:h-[480px]">
        {useGoogle && mapProvider !== "leaflet"
          ? <GoogleMap center={safeCenter} stores={stores} onPick={setPicked} onFallback={() => setUseGoogle(false)} />
          : <LeafletStreetMap center={safeCenter} stores={stores} onPick={setPicked} />}
      </div>
      {!pinned && (
        <p className="pointer-events-none absolute inset-x-0 top-4 z-[400] mx-auto w-fit rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-card">
          No pinned locations yet
        </p>
      )}
      {picked && (
        <div data-testid="map-card" className="absolute inset-x-3 bottom-3 z-[500] flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-card-hover backdrop-blur animate-in fade-in slide-in-from-bottom-2 duration-300 sm:left-auto sm:w-96">
          {picked.image && <img src={picked.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900">{picked.name}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5"><VendorBadge type={picked.vendorType} /><OpenBadge open={picked.isOpen} /></div>
          </div>
          <FavButton id={picked.id} className="ring-1 ring-slate-200" />
          {picked.route?.length > 1 && <p data-testid="map-card-route" className="w-full text-xs font-medium text-indigo-700">On the move · {picked.route.length} stops today{picked.locationUpdatedAt ? ` · here since ${new Date(picked.locationUpdatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}</p>}
          <div className="w-full empty:hidden"><SpecialsStrip s={picked} max={4} testid="map-card-specials" /></div>
          <div className="flex gap-2">
            <a data-testid="map-directions" href={directionsUrl(picked.lat, picked.lng)} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-white hover:bg-slate-800" aria-label="Get directions"><Navigation className="h-4 w-4" /></a>
            <button data-testid="map-browse" onClick={() => onBrowse(picked.id)} className="h-10 rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-semibold text-slate-900 hover:bg-slate-200">Browse</button>
          </div>
        </div>
      )}
    </div>
  );
}
