import React from "react";

const GoogleMap = React.lazy(() => import("@/components/GoogleMap"));

function MapFallback({ className = "h-full w-full" }) {
  return (
    <div
      className={`${className} grid place-items-center bg-[#f7f5ff] text-sm font-semibold text-[#6f7291]`}
    >
      Loading map...
    </div>
  );
}

function toLatLng(position) {
  if (!position) return null;
  if (Array.isArray(position)) {
    return { lat: Number(position[0]), lng: Number(position[1]) };
  }
  const lat = position.lat ?? position.latitude;
  const lng = position.lng ?? position.lon ?? position.longitude;
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  return { lat: Number(lat), lng: Number(lng) };
}

function collectMarkers(children, markers = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === Marker) {
      const position = toLatLng(child.props.position);
      if (position) markers.push({ position, label: child.props.label });
      return;
    }
    if (child.props?.children) collectMarkers(child.props.children, markers);
  });
  return markers;
}

export function MapContainer({ center, children, className = "", style }) {
  const mapCenter = toLatLng(center);
  const markers = collectMarkers(children);
  const height = style?.height || "100%";
  const width = style?.width || "100%";

  return (
    <div className={className} style={{ ...style, height, width }}>
      <React.Suspense fallback={<MapFallback />}>
        <GoogleMap
          center={mapCenter}
          markers={markers.length ? markers : mapCenter ? [{ position: mapCenter }] : []}
          className="h-full w-full"
        />
      </React.Suspense>
    </div>
  );
}

export function Marker() {
  return null;
}

export function Popup() {
  return null;
}

export function TileLayer() {
  return null;
}

export function Circle() {
  return null;
}

export function Polyline() {
  return null;
}

export function SetViewOnChange() {
  return null;
}
