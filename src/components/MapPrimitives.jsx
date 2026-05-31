import React from "react";

const GoogleMap = React.lazy(() => import("@/components/GoogleMap"));

function MapFallback({ className = "h-full w-full" }) {
  return (
    <div
      className={`${className} grid place-items-center bg-[#f2f3ff] text-sm font-semibold text-[#464555]`}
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
      const popup = collectPopupText(child.props.children);
      if (position) {
        markers.push({
          id: child.props.id ?? child.key ?? undefined,
          position,
          label: child.props.label,
          title: child.props.title,
          popup,
          icon: child.props.icon,
          animation: child.props.animation,
        });
      }
      return;
    }
    if (child.props?.children) collectMarkers(child.props.children, markers);
  });
  return markers;
}

function collectPopupText(children) {
  const parts = [];

  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) {
      if (typeof child === "string" || typeof child === "number") {
        parts.push(String(child));
      }
      return;
    }

    if (child.type === Popup) {
      parts.push(extractText(child.props.children));
    } else if (child.props?.children) {
      parts.push(extractText(child.props.children));
    }
  });

  return parts.filter(Boolean).join(" ").trim();
}

function extractText(children) {
  const parts = [];
  React.Children.forEach(children, (child) => {
    if (typeof child === "string" || typeof child === "number") {
      parts.push(String(child));
      return;
    }
    if (React.isValidElement(child) && child.props?.children) {
      parts.push(extractText(child.props.children));
    }
  });
  return parts.filter(Boolean).join(" ").trim();
}

function collectCircles(children, circles = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === Circle) {
      const circleCenter = toLatLng(child.props.center);
      if (circleCenter && Number.isFinite(Number(child.props.radius))) {
        circles.push({
          center: circleCenter,
          radius: Number(child.props.radius),
          pathOptions: child.props.pathOptions || {},
        });
      }
      return;
    }
    if (child.props?.children) collectCircles(child.props.children, circles);
  });
  return circles;
}

function collectPolylines(children, polylines = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === Polyline) {
      const path = (child.props.positions || [])
        .map(toLatLng)
        .filter(Boolean);
      if (path.length >= 2) {
        polylines.push({
          path,
          pathOptions: {
            color: child.props.color,
            weight: child.props.weight,
            dashArray: child.props.dashArray,
          },
        });
      }
      return;
    }
    if (child.props?.children) collectPolylines(child.props.children, polylines);
  });
  return polylines;
}

function collectGoogleChildren(children, googleChildren = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if ([Marker, Popup, TileLayer, Circle, Polyline, SetViewOnChange].includes(child.type)) {
      return;
    }
    googleChildren.push(child);
  });
  return googleChildren;
}

export function MapContainer({ center, children, className = "", style, zoom = 15 }) {
  const mapCenter = toLatLng(center);
  const markers = collectMarkers(children);
  const circles = collectCircles(children);
  const polylines = collectPolylines(children);
  const googleChildren = collectGoogleChildren(children);
  const height = style?.height || "100%";
  const width = style?.width || "100%";

  return (
    <div className={className} style={{ ...style, height, width }}>
      <React.Suspense fallback={<MapFallback />}>
        <GoogleMap
          center={mapCenter}
          circles={circles}
          markers={markers.length ? markers : mapCenter ? [{ position: mapCenter }] : []}
          polylines={polylines}
          zoom={zoom}
          className="h-full w-full"
        >
          {googleChildren}
        </GoogleMap>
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
