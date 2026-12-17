import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, X } from "lucide-react";
import { getMapsKey, loadMaps } from "@/lib/maps";
import { directionsUrl, VendorBadge, OpenBadge, FavButton } from "@/components/Cards";
import { SpecialsStrip } from "@/components/Specials";

const GoogleMap = ({ center, stores, onPick, onFallback }) => {
  const el = useRef(null);
  const mapRef = useRef(null);
  const objectsRef = useRef([]);
  const initialCenterRef = useRef({ lat: center.lat, lng: center.lng });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadMaps().then((g) => {
      if (!active || !el.current) return;
      mapRef.current = new g.maps.Map(el.current, {
        center: initialCenterRef.current,
        zoom: 13,
        disableDefaultUI: true,
        zoomControl: true,
        clickableIcons: false,
        styles: [{ stylers: [{ saturation: -60 }] }, { featureType: "poi", stylers: [{ visibility: "off" }] }],
      });
      setReady(true);
    }).catch(() => { if (active) onFallback?.(); });
    return () => {
      active = false;
      objectsRef.current.forEach((object) => object.setMap(null));
      objectsRef.current = [];
      mapRef.current = null;
    };
  }, [onFallback]);

  useEffect(() => {
    const map = mapRef.current;
    const g = window.google;
    if (!ready || !map || !g?.maps) return;
    const pos = { lat: center.lat, lng: center.lng };
    map.setCenter(pos);
    objectsRef.current.forEach((object) => object.setMap(null));
    const nextObjects = [
      new g.maps.Circle({ map, center: pos, radius: 10000, strokeColor: "#1C1915", strokeOpacity: 0.3, strokeWeight: 1, fillColor: "#F09A2A", fillOpacity: 0.05 }),
      new g.maps.Marker({ map, position: pos, icon: { path: g.maps.SymbolPath.CIRCLE, scale: 7, fillColor: "#1C1915", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } }),
    ];
    stores.filter((s) => s.lat != null && s.lng != null).forEach((s) => {
      const m = new g.maps.Marker({
        map,
        position: { lat: s.lat, lng: s.lng },
        title: s.name,
        icon: { path: g.maps.SymbolPath.CIRCLE, scale: 11, fillColor: s.vendorType === "thela" ? "#F09A2A" : "#1C1915", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 },
      });
      m.addListener("click", () => onPick(s));
      nextObjects.push(m);
      if (s.route?.length > 1) {
        nextObjects.push(new g.maps.Polyline({
          map,
          path: [...s.route, { lat: s.lat, lng: s.lng }],
          strokeColor: "#F09A2A",
          strokeOpacity: 0.85,
          strokeWeight: 3,
          icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 }, offset: "0", repeat: "12px" }],
        }));
      }
    });
    objectsRef.current = nextObjects;
  }, [ready, center.lat, center.lng, stores, onPick]);

  return <div ref={el} className="h-full w-full" />;
};

const LeafletStreetMap = ({ center, stores, onPick }) => {
  const el = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const initialCenterRef = useRef([center.lat, center.lng]);
  const lastCenterRef = useRef(null);

  useEffect(() => {
    if (!el.current) return undefined;
    const initial = initialCenterRef.current;
    const map = L.map(el.current, {
      center: initial,
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;
    lastCenterRef.current = `${initial[0]},${initial[1]}`;

    L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      subdomains: "abcd",
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    const nextKey = `${center.lat},${center.lng}`;
    if (lastCenterRef.current !== nextKey) {
      map.setView([center.lat, center.lng], map.getZoom(), { animate: true });
      lastCenterRef.current = nextKey;
    }

    group.clearLayers();

    L.circle([center.lat, center.lng], {
      radius: 10000,
      color: "#7C5E3C",
      weight: 1.5,
      opacity: 0.4,
      fillColor: "#F09A2A",
      fillOpacity: 0.05,
      dashArray: "6 6",
    }).addTo(group);

    const userIcon = L.divIcon({
      className: "",
      html: `<div style="width:16px;height:16px;border-radius:9999px;background:#1C1915;border:3px solid #FAF7F2;box-shadow:0 2px 8px rgba(28,25,21,0.35);"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    L.marker([center.lat, center.lng], { icon: userIcon }).addTo(group);

    stores.filter((s) => s.lat != null && s.lng != null).forEach((s) => {
      const isThela = s.vendorType === "thela";
      const pinColor = isThela ? "#C2620C" : "#1C1915";
      const badgeText = isThela ? "T" : "S";
      const markerIcon = L.divIcon({
        className: "",
        html: `<div style="position:relative;display:grid;place-items:center;width:34px;height:34px;border-radius:9999px;background:${pinColor};color:#FAF7F2;font-weight:700;font-size:12px;border:3px solid #FAF7F2;box-shadow:0 4px 12px rgba(28,25,21,0.28);cursor:pointer;">${badgeText}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const marker = L.marker([s.lat, s.lng], { icon: markerIcon, title: s.name }).addTo(group);
      marker.on("click", () => onPick(s));

      if (s.route?.length > 1) {
        L.polyline([...s.route.map((p) => [p.lat, p.lng]), [s.lat, s.lng]], {
          color: "#C2620C",
          weight: 3,
          opacity: 0.8,
          dashArray: "6 6",
        }).addTo(group);
      }
    });
  }, [center.lat, center.lng, stores, onPick]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full z-0" />
      <span className="pointer-events-none absolute right-3 top-3 z-[400] rounded-full border border-[#E5DDD0] bg-[#FAF7F2]/95 px-3 py-1 text-[11px] font-semibold text-[#5C5347] shadow-card">
        10 km radius
      </span>
    </div>
  );
};

export default function StoreMap({ center, stores = [], onBrowse, mapProvider }) {
  const [picked, setPicked] = useState(null);
  const [useGoogle, setUseGoogle] = useState(false);
  const handleFallback = useCallback(() => setUseGoogle(false), []);
  const safeCenter = center?.lat != null && center?.lng != null ? center : { lat: 13.6288, lng: 79.4192 };
  const pinned = stores.filter((s) => s.lat != null).length;

  useEffect(() => {
    if (mapProvider === "leaflet") { setUseGoogle(false); return undefined; }
    let live = true;
    getMapsKey().then((k) => { if (live && k) setUseGoogle(true); }).catch(() => null);
    return () => { live = false; };
  }, [mapProvider]);

  return (
    <div data-testid="store-map" className="relative overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white shadow-card">
      <div className="h-[380px] sm:h-[460px]">
        {useGoogle && mapProvider !== "leaflet"
          ? <GoogleMap center={safeCenter} stores={stores} onPick={setPicked} onFallback={handleFallback} />
          : <LeafletStreetMap center={safeCenter} stores={stores} onPick={setPicked} />}
      </div>
      {!pinned && (
        <p className="pointer-events-none absolute inset-x-0 top-4 z-[400] mx-auto w-fit rounded-full border border-[#E5DDD0] bg-[#FAF7F2]/95 px-3 py-1.5 text-xs font-medium text-[#5C5347] shadow-card">
          No pinned locations yet
        </p>
      )}
      {picked && (
        <div data-testid="map-card" className="absolute inset-x-3 bottom-3 z-[500] flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2]/95 p-3.5 shadow-card-hover backdrop-blur animate-in fade-in slide-in-from-bottom-2 duration-300 sm:left-auto sm:w-96">
          {picked.image && <img src={picked.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-[#1C1915]">{picked.name}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5"><VendorBadge type={picked.vendorType} /><OpenBadge open={picked.isOpen} /></div>
          </div>
          <div className="flex items-center gap-1.5">
            <FavButton id={picked.id} className="ring-1 ring-[#E5DDD0]" />
            <button type="button" onClick={() => setPicked(null)} aria-label="Close store preview" className="grid h-11 w-11 place-items-center rounded-full border border-[#E5DDD0] bg-white text-[#5C5347] hover:bg-[#F3EEE6] hover:text-[#1C1915]">
              <X className="h-4 w-4" />
            </button>
          </div>
          {picked.route?.length > 1 && <p data-testid="map-card-route" className="w-full text-xs font-medium text-[#9C4A0E]">On the move · {picked.route.length} stops today{picked.locationUpdatedAt ? ` · here since ${new Date(picked.locationUpdatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}</p>}
          <div className="w-full empty:hidden"><SpecialsStrip s={picked} max={4} testid="map-card-specials" /></div>
          <div className="flex w-full gap-2 sm:w-auto">
            <a data-testid="map-directions" href={directionsUrl(picked.lat, picked.lng)} target="_blank" rel="noreferrer" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1C1915] text-[#FAF7F2] hover:bg-[#332D26]" aria-label="Get directions"><Navigation className="h-4 w-4" /></a>
            <button type="button" data-testid="map-browse" onClick={() => onBrowse(picked.id)} className="h-11 flex-1 rounded-xl border border-[#D8CBB8] bg-white px-4 text-sm font-semibold text-[#1C1915] hover:bg-[#F3EEE6] sm:flex-none">Browse store</button>
          </div>
        </div>
      )}
    </div>
  );
}
