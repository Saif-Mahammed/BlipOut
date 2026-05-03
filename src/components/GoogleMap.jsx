import { Circle, GoogleMap as GMap, Marker, Polyline, useJsApiLoader } from "@react-google-maps/api";

const LIBRARIES = ["places"];

export default function GoogleMap({
  center,
  circles = [],
  markers = [],
  polylines = [],
  draggableMarker = false,
  onMarkerDrag,
  zoom = 15,
  className = "w-full h-64 rounded-2xl",
}) {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries: LIBRARIES,
  });

  if (!center) {
    return <div className={`grid place-items-center bg-gray-100 text-sm text-gray-500 ${className}`}>Map unavailable</div>;
  }

  if (!isLoaded) {
    return <div className={`bg-gray-100 ${className}`} />;
  }

  return (
    <GMap
      mapContainerClassName={className}
      center={center}
      zoom={zoom}
      options={{
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        gestureHandling: "greedy",
        styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
      }}
    >
      {markers.map((marker, index) => (
        <Marker
          key={`${marker.position.lat}-${marker.position.lng}-${index}`}
          position={marker.position}
          label={marker.label}
          draggable={draggableMarker && index === 0}
          onDragEnd={
            draggableMarker && index === 0 && onMarkerDrag
              ? (event) =>
                  onMarkerDrag({
                    lat: event.latLng.lat(),
                    lon: event.latLng.lng(),
                  })
              : undefined
          }
        />
      ))}
      {circles.map((circle, index) => (
        <Circle
          key={`${circle.center.lat}-${circle.center.lng}-${circle.radius}-${index}`}
          center={circle.center}
          radius={circle.radius}
          options={{
            fillColor: circle.pathOptions?.fillColor || "#6c5ce7",
            fillOpacity: circle.pathOptions?.fillOpacity ?? 0.08,
            strokeColor: circle.pathOptions?.color || "#6c5ce7",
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
            strokeColor: polyline.pathOptions?.color || "#6c5ce7",
            strokeOpacity: polyline.pathOptions?.opacity ?? 0.9,
            strokeWeight: polyline.pathOptions?.weight || 3,
            clickable: false,
            geodesic: true,
          }}
        />
      ))}
    </GMap>
  );
}
