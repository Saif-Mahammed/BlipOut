import {
  Circle,
  GoogleMap as GMap,
  InfoWindow,
  MarkerF,
  Polyline,
  useJsApiLoader,
} from "@react-google-maps/api";
import { useEffect, useState } from "react";
import { getPublicMapsConfig } from "@/lib/api";

const LIBRARIES = ["places"];
let cachedRuntimeMapsConfigPromise = null;

function fetchRuntimeMapsKey() {
  if (!cachedRuntimeMapsConfigPromise) {
    cachedRuntimeMapsConfigPromise = getPublicMapsConfig()
      .then((response) => response?.data?.apiKey?.trim() || "")
      .catch((error) => {
        cachedRuntimeMapsConfigPromise = null;
        throw error;
      });
  }
  return cachedRuntimeMapsConfigPromise;
}
const DEFAULT_MAP_OPTIONS = {
  disableDefaultUI: true,
  zoomControl: true,
  gestureHandling: "greedy",
  styles: [
    { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "transit", stylers: [{ visibility: "off" }] },
  ],
};

function normalizeMarkerIcon(icon) {
  if (!icon || !window.google?.maps) return icon;
  if (typeof icon === "string") {
    return icon.startsWith("http://") || icon.startsWith("https://") || icon.startsWith("data:")
      ? { url: icon }
      : undefined;
  }
  if (!icon.scaledSize && !icon.anchor) return icon;
  return {
    ...icon,
    scaledSize: icon.scaledSize
      ? new window.google.maps.Size(icon.scaledSize.width, icon.scaledSize.height)
      : undefined,
    anchor: icon.anchor
      ? new window.google.maps.Point(icon.anchor.x, icon.anchor.y)
      : undefined,
  };
}

function FallbackOpenStreetMap({ center, className }) {
  const lat = Number(center.lat);
  const lng = Number(center.lng);
  const delta = 0.012;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;

  return (
    <div className={`relative overflow-hidden bg-[#f2f3ff] ${className}`}>
      <iframe
        title="Location Map"
        src={osmUrl}
        className="h-full w-full border-0"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <a
        href={googleMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2.5 right-2.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#4f46e5] shadow-md transition hover:bg-white"
      >
        Open in Google Maps
      </a>
    </div>
  );
}

export default function GoogleMap({
  center,
  children,
  circles = [],
  markers = [],
  polylines = [],
  draggableMarker = false,
  onMarkerDrag,
  zoom = 15,
  className = "w-full h-64 rounded-2xl",
}) {
  const configuredApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || "";
  const hasCenter = Boolean(center);
  const [apiKey, setApiKey] = useState(configuredApiKey);
  const [isLoadingKey, setIsLoadingKey] = useState(!configuredApiKey);

  useEffect(() => {
    if (configuredApiKey || !hasCenter) return undefined;

    let isCurrent = true;
    fetchRuntimeMapsKey()
      .then((runtimeKey) => {
        if (!isCurrent) return;
        if (runtimeKey) {
          setApiKey(runtimeKey);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isCurrent) setIsLoadingKey(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [configuredApiKey, hasCenter]);

  if (!center) {
    return <div className={`grid place-items-center bg-gray-100 text-sm text-gray-500 ${className}`}>Map unavailable</div>;
  }

  if (!apiKey) {
    if (isLoadingKey) {
      return (
        <div className={`grid place-items-center bg-[#f2f3ff] px-4 text-center text-sm text-[#464555] ${className}`}>
          <span>Loading map…</span>
        </div>
      );
    }
    return <FallbackOpenStreetMap center={center} className={className} />;
  }

  return (
    <LoadedGoogleMap
      center={center}
      children={children}
      circles={circles}
      markers={markers}
      polylines={polylines}
      draggableMarker={draggableMarker}
      onMarkerDrag={onMarkerDrag}
      zoom={zoom}
      className={className}
      apiKey={apiKey}
    />
  );
}

function LoadedGoogleMap({
  center,
  children,
  circles,
  markers,
  polylines,
  draggableMarker,
  onMarkerDrag,
  zoom,
  className,
  apiKey,
}) {
  const [activeMarkerIndex, setActiveMarkerIndex] = useState(null);
  const [authFailed, setAuthFailed] = useState(false);
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: LIBRARIES,
  });

  useEffect(() => {
    const previousHandler = window.gm_authFailure;
    window.gm_authFailure = () => {
      setAuthFailed(true);
      if (typeof previousHandler === "function") previousHandler();
    };
    return () => {
      window.gm_authFailure = previousHandler;
    };
  }, []);

  if (loadError || authFailed) {
    return <FallbackOpenStreetMap center={center} className={className} />;
  }

  if (!isLoaded) {
    return <div className={`bg-gray-100 ${className}`} />;
  }

  return (
    <GMap
      mapContainerClassName={className}
      center={center}
      zoom={zoom}
      options={DEFAULT_MAP_OPTIONS}
    >
      {markers.map((marker, index) => (
        <MarkerF
          key={marker.id ?? marker.key ?? `marker-${marker.title ?? marker.label ?? index}`}
          position={marker.position}
          label={marker.label}
          icon={normalizeMarkerIcon(marker.icon)}
          animation={
            marker.animation === "bounce" && window.google?.maps?.Animation
              ? window.google.maps.Animation.BOUNCE
              : undefined
          }
          draggable={draggableMarker && index === 0}
          title={marker.title || marker.popup || marker.label}
          onClick={() => setActiveMarkerIndex(index)}
          onDragEnd={
            draggableMarker && index === 0 && onMarkerDrag
              ? (event) =>
                  onMarkerDrag({
                    lat: event.latLng.lat(),
                    lon: event.latLng.lng(),
                  })
              : undefined
          }
        >
          {activeMarkerIndex === index && (marker.popup || marker.title) ? (
            <InfoWindow onCloseClick={() => setActiveMarkerIndex(null)}>
              <div className="max-w-[220px] text-sm text-[#131b2e]">
                {marker.popup || marker.title}
              </div>
            </InfoWindow>
          ) : null}
        </MarkerF>
      ))}
      {circles.map((circle, index) => (
        <Circle
          key={`${circle.center.lat}-${circle.center.lng}-${circle.radius}-${index}`}
          center={circle.center}
          radius={circle.radius}
          options={{
            fillColor: circle.pathOptions?.fillColor || "#4f46e5",
            fillOpacity: circle.pathOptions?.fillOpacity ?? 0.08,
            strokeColor: circle.pathOptions?.color || "#4f46e5",
            strokeOpacity: 0.65,
            strokeWeight: circle.pathOptions?.weight || 1,
          }}
        />
      ))}
      {polylines.map((polyline, index) => (
        <Polyline
          key={`${polyline.path.map((point) => `${point.lat},${point.lng}`).join("|")}-${index}`}
          path={polyline.path}
          options={{
            strokeColor: polyline.pathOptions?.color || "#4f46e5",
            strokeOpacity: polyline.pathOptions?.opacity ?? 0.9,
            strokeWeight: polyline.pathOptions?.weight || 3,
            clickable: false,
            geodesic: true,
          }}
        />
      ))}
      {children}
    </GMap>
  );
}
