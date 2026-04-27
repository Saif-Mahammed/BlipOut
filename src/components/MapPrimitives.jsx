import React from "react";
import GoogleMap from "@/components/GoogleMap";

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
      <GoogleMap
        center={mapCenter}
        markers={markers.length ? markers : mapCenter ? [{ position: mapCenter }] : []}
        className="h-full w-full"
      />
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
