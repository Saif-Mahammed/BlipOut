import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ExternalLink, LocateFixed, Navigation, Phone, X } from "lucide-react";
import { getMapsKey, hasMapsAuthFailed, loadMaps, MAPS_AUTH_FAILED_EVENT } from "@/lib/maps";
import { openBlipOutDialer } from "@/lib/voiceCall";
import { directionsUrl, VendorBadge, OpenBadge, FavButton } from "@/components/Cards";
import { Img } from "@/components/Primitives";
import { SpecialsStrip } from "@/components/Specials";

const SHOP_COLOR = "#22252A";
const THELA_PALETTE = [
  "#E59500", // marketplace blue
  "#E59500", // sage teal
  "#C98200", // honey ochre
  "#C98200", // deep blue
  "#4E463E", // cocoa
  "#519283", // eucalyptus
  "#C98200", // warm amber
  "#7A4E00", // navy blue
];

function thelaColorMap(stores = []) {
  const map = new Map();
  let idx = 0;
  for (const s of stores) {
    if (s.vendorType === "thela" && !map.has(String(s.id))) {
      map.set(String(s.id), THELA_PALETTE[idx % THELA_PALETTE.length]);
      idx += 1;
    }
  }
  return map;
}

function distanceKmBetween(a, b) {
  if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function formatFreshness(iso) {
  if (!iso) return "";
  const secs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 15) return "LIVE now";
  if (secs < 60) return `Moved ${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `Moved ${mins}m ago`;
  return `Updated ${new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
}

const GoogleMap = ({ center, stores, colorByThela, directionTarget, fitNonce, onPick, onFallback }) => {
  const el = useRef(null);
  const mapRef = useRef(null);
  const objectsRef = useRef([]);
  const didAutoFitRef = useRef(false);
  const initialCenterRef = useRef({ lat: center.lat, lng: center.lng });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const onAuthFailed = () => { if (active) onFallback?.(); };
    window.addEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
    if (hasMapsAuthFailed()) {
      onFallback?.();
      return () => { active = false; window.removeEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed); };
    }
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
      window.removeEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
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
    objectsRef.current.forEach((object) => object.setMap(null));
    const pinnedStores = stores.filter((s) => s.lat != null && s.lng != null);
    const nextObjects = [
      new g.maps.Circle({ map, center: pos, radius: 10000, strokeColor: "#22252A", strokeOpacity: 0.25, strokeWeight: 1, fillColor: "#F09A2A", fillOpacity: 0.04 }),
      new g.maps.Marker({ map, position: pos, icon: { path: g.maps.SymbolPath.CIRCLE, scale: 7, fillColor: "#22252A", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } }),
    ];
    pinnedStores.forEach((s) => {
      const isThela = s.vendorType === "thela";
      const pinColor = isThela ? (colorByThela.get(String(s.id)) || THELA_PALETTE[0]) : SHOP_COLOR;
      const m = new g.maps.Marker({
        map,
        position: { lat: s.lat, lng: s.lng },
        title: s.name,
        icon: {
          path: g.maps.SymbolPath.CIRCLE,
          scale: isThela ? 13 : 10,
          fillColor: pinColor,
          fillOpacity: 1,
          strokeColor: "#E8ECEB",
          strokeWeight: 3,
        },
        label: {
          text: isThela ? "T" : "S",
          color: "#E8ECEB",
          fontSize: "10px",
          fontWeight: "700",
        },
      });
      m.addListener("click", () => onPick(s));
      nextObjects.push(m);
      if (isThela && s.route?.length > 1) {
        const path = [...s.route.map((p) => ({ lat: p.lat, lng: p.lng })), { lat: s.lat, lng: s.lng }];
        nextObjects.push(new g.maps.Polyline({
          map,
          path,
          strokeColor: "#E8ECEB",
          strokeOpacity: 0.9,
          strokeWeight: 7,
        }));
        nextObjects.push(new g.maps.Polyline({
          map,
          path,
          strokeColor: pinColor,
          strokeOpacity: 0.95,
          strokeWeight: 4,
        }));
      }
    });
    if (directionTarget?.lat != null && directionTarget?.lng != null) {
      const dirColor = directionTarget.vendorType === "thela"
        ? (colorByThela.get(String(directionTarget.id)) || THELA_PALETTE[0])
        : "#E59500";
      nextObjects.push(new g.maps.Polyline({
        map,
        path: [pos, { lat: directionTarget.lat, lng: directionTarget.lng }],
        strokeColor: dirColor,
        strokeOpacity: 0.9,
        strokeWeight: 4,
        icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 }, offset: "0", repeat: "14px" }],
      }));
      const bounds = new g.maps.LatLngBounds();
      bounds.extend(pos);
      bounds.extend({ lat: directionTarget.lat, lng: directionTarget.lng });
      map.fitBounds(bounds, 64);
    } else if ((!didAutoFitRef.current && pinnedStores.length > 0) || fitNonce > 0) {
      const bounds = new g.maps.LatLngBounds();
      bounds.extend(pos);
      pinnedStores.forEach((s) => bounds.extend({ lat: s.lat, lng: s.lng }));
      map.fitBounds(bounds, 56);
      if (pinnedStores.length > 0) didAutoFitRef.current = true;
    }
    objectsRef.current = nextObjects;
  }, [ready, center.lat, center.lng, stores, colorByThela, directionTarget, fitNonce, onPick]);

  return <div ref={el} className="h-full w-full" />;
};

const LeafletStreetMap = ({ center, stores, colorByThela, directionTarget, fitNonce, onPick }) => {
  const el = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const didAutoFitRef = useRef(false);
  const initialCenterRef = useRef([center.lat, center.lng]);
  const lastFitNonceRef = useRef(0);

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

    layerGroupRef.current = L.layerGroup().addTo(map);

    const fixSize = () => { if (mapRef.current) mapRef.current.invalidateSize(); };
    const t1 = window.setTimeout(fixSize, 120);
    const t2 = window.setTimeout(fixSize, 420);
    let ro;
    if (typeof ResizeObserver !== "undefined" && el.current) {
      ro = new ResizeObserver(fixSize);
      ro.observe(el.current);
    }

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    L.circle([center.lat, center.lng], {
      radius: 10000,
      color: "#4E5659",
      weight: 1.5,
      opacity: 0.35,
      fillColor: "#F09A2A",
      fillOpacity: 0.04,
      dashArray: "6 6",
    }).addTo(group);

    const userIcon = L.divIcon({
      className: "",
      html: `<div style="position:relative;width:18px;height:18px;"><span class="blip-map-radar"></span><div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#E59500;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(42,37,32,0.32);"></div></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([center.lat, center.lng], { icon: userIcon }).addTo(group);

    const pinnedStores = stores.filter((s) => s.lat != null && s.lng != null);
    pinnedStores.forEach((s) => {
      const isThela = s.vendorType === "thela";
      const pinColor = isThela ? (colorByThela.get(String(s.id)) || THELA_PALETTE[0]) : SHOP_COLOR;
      const badgeText = isThela ? "T" : "S";
      const safeName = String(s.name || "").replace(/[<>&"]/g, "");
      const labelHtml = isThela && safeName
        ? `<div style="position:absolute;top:100%;left:50%;transform:translate(-50%,4px);white-space:nowrap;border-radius:9999px;background:#22252A;color:#E8ECEB;padding:1px 7px;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(34, 37, 42,0.3);border:1px solid rgba(250,247,242,0.8);max-width:110px;overflow:hidden;text-overflow:ellipsis;">${safeName}</div>`
        : "";
      const pulseRing = isThela
        ? `<span class="blip-map-thela-ring" style="color:${pinColor};"></span>`
        : "";
      const markerIcon = L.divIcon({
        className: "",
        html: `<div style="position:relative;display:grid;place-items:center;width:${isThela ? 36 : 32}px;height:${isThela ? 36 : 32}px;border-radius:${isThela ? "9999px" : "10px"};background:${pinColor};color:#E8ECEB;font-weight:700;font-size:12px;border:3px solid #E8ECEB;box-shadow:0 4px 12px rgba(34, 37, 42,0.3);cursor:pointer;">${pulseRing}${badgeText}${labelHtml}</div>`,
        iconSize: [isThela ? 36 : 32, isThela ? 36 : 32],
        iconAnchor: [isThela ? 18 : 16, isThela ? 18 : 16],
      });
      const marker = L.marker([s.lat, s.lng], { icon: markerIcon, title: s.name }).addTo(group);
      marker.on("click", () => onPick(s));

      if (isThela && s.route?.length > 1) {
        const latlngs = [...s.route.map((p) => [p.lat, p.lng]), [s.lat, s.lng]];
        L.polyline(latlngs, {
          color: "#E8ECEB",
          weight: 7,
          opacity: 0.9,
        }).addTo(group);
        L.polyline(latlngs, {
          color: pinColor,
          weight: 4,
          opacity: 0.95,
        }).addTo(group);
        L.circleMarker(latlngs[0], {
          radius: 4,
          color: "#E8ECEB",
          weight: 2,
          fillColor: pinColor,
          fillOpacity: 1,
        }).addTo(group);
      }
    });

    const manualFit = fitNonce !== lastFitNonceRef.current;
    if (manualFit) lastFitNonceRef.current = fitNonce;

    if (directionTarget?.lat != null && directionTarget?.lng != null) {
      const dirColor = directionTarget.vendorType === "thela"
        ? (colorByThela.get(String(directionTarget.id)) || THELA_PALETTE[0])
        : "#E59500";
      const dirLine = L.polyline([[center.lat, center.lng], [directionTarget.lat, directionTarget.lng]], {
        color: dirColor,
        weight: 4,
        opacity: 0.92,
        dashArray: "8 8",
        className: "blip-map-route-flow",
      }).addTo(group);
      map.fitBounds(dirLine.getBounds(), { padding: [56, 56], maxZoom: 16 });
    } else if ((!didAutoFitRef.current && pinnedStores.length > 0) || manualFit) {
      const pts = [[center.lat, center.lng], ...pinnedStores.map((s) => [s.lat, s.lng])];
      if (pts.length > 1) {
        map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 16, animate: true });
      } else {
        map.setView([center.lat, center.lng], 14, { animate: true });
      }
      if (pinnedStores.length > 0) didAutoFitRef.current = true;
    }
  }, [center.lat, center.lng, stores, colorByThela, directionTarget, fitNonce, onPick]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full z-0" />
      <span className="pointer-events-none absolute right-3 top-3 z-[400] rounded-full border border-[#CFD6D4] bg-[#E8ECEB]/95 px-3 py-1 text-[11px] font-semibold text-[#4E5659] shadow-card">
        10 km radius
      </span>
    </div>
  );
};

export default function StoreMap({ center, stores = [], onBrowse, mapProvider }) {
  const [picked, setPicked] = useState(null);
  const [showDirections, setShowDirections] = useState(false);
  const [useGoogle, setUseGoogle] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const handleFallback = useCallback(() => setUseGoogle(false), []);
  const safeCenter = useMemo(
    () => (center?.lat != null && center?.lng != null ? center : { lat: 13.6288, lng: 79.4192 }),
    [center],
  );
  const pinned = stores.filter((s) => s.lat != null).length;
  const liveThelaCount = stores.filter((s) => s.vendorType === "thela" && s.lat != null).length;
  const livePicked = useMemo(
    () => (picked ? (stores.find((s) => String(s.id) === String(picked.id)) || picked) : null),
    [picked, stores],
  );
  const colorByThela = useMemo(() => thelaColorMap(stores), [stores]);
  const handlePick = useCallback((s) => {
    setPicked(s);
    setShowDirections(false);
  }, []);
  const directionTarget = showDirections && livePicked ? livePicked : null;
  const pickedDistKm = useMemo(
    () => (livePicked ? distanceKmBetween(safeCenter, livePicked) : null),
    [safeCenter, livePicked],
  );

  useEffect(() => {
    if (mapProvider === "leaflet" || hasMapsAuthFailed()) { setUseGoogle(false); return undefined; }
    let live = true;
    const onAuthFailed = () => { if (live) setUseGoogle(false); };
    window.addEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
    getMapsKey().then((k) => { if (live && k && !hasMapsAuthFailed()) setUseGoogle(true); }).catch(() => null);
    return () => {
      live = false;
      window.removeEventListener(MAPS_AUTH_FAILED_EVENT, onAuthFailed);
    };
  }, [mapProvider]);

  return (
    <div data-testid="store-map" className="relative overflow-hidden rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
      <div className="h-[380px] sm:h-[460px]">
        {useGoogle && mapProvider !== "leaflet"
          ? <GoogleMap center={safeCenter} stores={stores} colorByThela={colorByThela} directionTarget={directionTarget} fitNonce={fitNonce} onPick={handlePick} onFallback={handleFallback} />
          : <LeafletStreetMap center={safeCenter} stores={stores} colorByThela={colorByThela} directionTarget={directionTarget} fitNonce={fitNonce} onPick={handlePick} />}
      </div>
      {pinned > 0 && (
        <div className="absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => { setShowDirections(false); setFitNonce((n) => n + 1); }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#CFD6D4] bg-[#E8ECEB]/95 px-3 py-1.5 text-[11px] font-semibold text-[#22252A] shadow-card transition hover:bg-[#F7F8F7]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#4E5659]" /> Fit all ({pinned})
          </button>
          {liveThelaCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-[#FDF3DC]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#573700] shadow-card">
              <span className="h-2 w-2 rounded-full bg-[#E59500] animate-pulse" />
              LIVE · {liveThelaCount} {liveThelaCount === 1 ? "cart" : "carts"}
            </span>
          )}
        </div>
      )}
      {!pinned && (
        <p className="pointer-events-none absolute inset-x-0 top-4 z-[400] mx-auto w-fit rounded-full border border-[#CFD6D4] bg-[#E8ECEB]/95 px-3 py-1.5 text-xs font-medium text-[#4E5659] shadow-card">
          No pinned locations yet
        </p>
      )}
      {livePicked && (
        <div data-testid="map-card" className="absolute inset-x-3 bottom-3 z-[500] flex flex-wrap items-center gap-3 rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB]/95 p-3.5 shadow-card-hover backdrop-blur animate-in fade-in slide-in-from-bottom-2 duration-300 sm:left-auto sm:w-96">
          <Img src={livePicked.image} name={livePicked.name} className="h-14 w-14 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-[#22252A]">{livePicked.name}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <VendorBadge type={livePicked.vendorType} />
              <OpenBadge open={livePicked.isOpen} />
              {livePicked.vendorType === "thela" && (
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full ring-2 ring-[#F7F8F7]"
                  style={{ backgroundColor: colorByThela.get(String(livePicked.id)) || THELA_PALETTE[0] }}
                  title="Cart route color"
                />
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {livePicked.vendorType !== "thela" && <FavButton id={livePicked.id} className="ring-1 ring-[#CFD6D4]" />}
            <button type="button" onClick={() => { setPicked(null); setShowDirections(false); }} aria-label="Close store preview" className="grid h-11 w-11 place-items-center rounded-full border border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:bg-[#DDE3E1] hover:text-[#22252A]">
              <X className="h-4 w-4" />
            </button>
          </div>
          {livePicked.vendorType === "thela" && (
            <p data-testid="map-card-route" className="w-full text-xs font-medium text-[#9C4A0E]">
              {livePicked.route?.length > 1 ? `On the move · ${livePicked.route.length} stops today` : "Live street cart"}
              {livePicked.locationUpdatedAt ? ` · ${formatFreshness(livePicked.locationUpdatedAt)}` : ""}
            </p>
          )}
          {livePicked.vendorType === "thela" && livePicked.callFormatted && (
            <button
              type="button"
              onClick={() => openBlipOutDialer({ number: livePicked.callNumber })}
              className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Phone className="h-3 w-3" /> Call (within 200m)
            </button>
          )}
          {showDirections && pickedDistKm != null && (
            <p className="w-full rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 py-1.5 text-xs font-semibold text-[#22252A]">
              {pickedDistKm < 1 ? `${Math.round(pickedDistKm * 1000)} m away` : `${pickedDistKm.toFixed(1)} km away`} · ~{Math.max(1, Math.round(pickedDistKm * 12))} min walk
            </p>
          )}
          <div className="w-full empty:hidden"><SpecialsStrip s={livePicked} max={4} testid="map-card-specials" /></div>
          <div className="flex w-full gap-2">
            <button
              type="button"
              data-testid="map-inapp-directions"
              onClick={() => setShowDirections((v) => !v)}
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                showDirections
                  ? "bg-[#4E5659] text-[#E8ECEB]"
                  : "bg-[#22252A] text-[#E8ECEB] hover:bg-[#2E333A]"
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              {showDirections ? "Hide route" : "Directions"}
            </button>
            <a data-testid="map-directions" href={directionsUrl(livePicked.lat, livePicked.lng)} target="_blank" rel="noreferrer" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]" aria-label="Open in Google Maps" title="Open in Google Maps">
              <ExternalLink className="h-4 w-4" />
            </a>
            <button type="button" data-testid="map-browse" onClick={() => onBrowse(livePicked.id)} className="h-11 flex-1 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 text-sm font-semibold text-[#22252A] hover:bg-[#DDE3E1]">Browse</button>
          </div>
        </div>
      )}
    </div>
  );
}
