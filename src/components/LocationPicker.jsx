import { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search, Check } from "lucide-react";
import { toast } from "sonner";
import { useShop } from "@/context/ShopContext";
import { getMapsKey, loadMaps, staticMap } from "@/lib/maps";
import { Btn } from "@/components/Primitives";
import ResponsiveSheet from "@/components/ResponsiveSheet";

const RadiusPreview = ({ lat, lng }) => {
  const [key, setKey] = useState("");
  useEffect(() => { getMapsKey().then(setKey).catch(() => null); }, []);
  const src = staticMap(lat, lng, { zoom: 11, key });
  const osmSrc = lat != null && lng != null
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(`${lng - 0.045},${lat - 0.03},${lng + 0.045},${lat + 0.03}`)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`
    : null;
  return (
    <div data-testid="radius-preview" className="relative aspect-[2/1] overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200">
      {src ? <img src={src} alt="Delivery radius" className="h-full w-full object-cover" /> : osmSrc ? <iframe title="Neighborhood map" src={osmSrc} className="pointer-events-none h-full w-full border-0" loading="lazy" /> : null}
      <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-slate-900/40 bg-slate-900/[0.04]" />
      <span className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900 ring-4 ring-white" />
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-card">Within 10 km</span>
    </div>
  );
};

const searchOsm = (q) =>
  fetch(`https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } })
    .then((r) => r.json())
    .then((rows) => rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) })));

export default function LocationPicker() {
  const { location, setLocation, locationOpen, setLocationOpen } = useShop();
  const [draft, setDraft] = useState(location);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [mapsUnavailable, setMapsUnavailable] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => { if (locationOpen) { setDraft(location); setQuery(""); setResults([]); setLocationError(""); setMapsUnavailable(false); } }, [locationOpen, location]);

  useEffect(() => {
    if (!locationOpen) return;
    let ac;
    const t = setTimeout(() => {
      getMapsKey().then((k) => {
        if (!k) { setMapsUnavailable(true); return null; }
        return loadMaps().then((g) => {
          if (!inputRef.current) return;
          ac = new g.maps.places.Autocomplete(inputRef.current, { componentRestrictions: { country: "in" }, fields: ["formatted_address", "geometry", "name"] });
          ac.addListener("place_changed", () => {
            const p = ac.getPlace();
            if (!p.geometry) return;
            setDraft({ label: p.formatted_address || p.name, lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
          });
        });
      }).catch(() => {
        setMapsUnavailable(true);
      });
    }, 120);
    return () => { clearTimeout(t); if (ac) window.google?.maps.event.clearInstanceListeners(ac); };
  }, [locationOpen]);

  useEffect(() => {
    if (!mapsUnavailable || query.trim().length < 3) { setResults([]); return; }
    const t = setTimeout(() => searchOsm(query.trim()).then(setResults).catch(() => setResults([])), 500);
    return () => clearTimeout(t);
  }, [query, mapsUnavailable]);

  const useCurrent = () => {
    if (!navigator.geolocation) return toast.error("Location isn't available on this device");
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        let label = `Current location (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
        try {
          const k = await getMapsKey();
          if (k) {
            const g = await loadMaps();
            const { results: r } = await new g.maps.Geocoder().geocode({ location: { lat: coords.latitude, lng: coords.longitude } });
            label = r?.[0]?.formatted_address || label;
          } else {
            const osm = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.latitude}&lon=${coords.longitude}`, { headers: { Accept: "application/json" } }).then((r) => r.json());
            label = osm?.display_name || label;
          }
        } catch { /* label stays generic if geocoding fails */ }
        setDraft({ label, lat: coords.latitude, lng: coords.longitude });
        setLocationError("");
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        const messages = {
          1: "Location access is blocked. Allow it in your browser or app settings, then try again.",
          2: "Your device could not determine its location. Turn on Location or search for your area.",
          3: "Location lookup timed out. Try again or search for your neighborhood.",
        };
        setLocationError(messages[error?.code] || "We couldn't get your location. Search for your neighborhood instead.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }
    );
  };

  const save = () => { setLocation(draft); setLocationOpen(false); toast.success("Location updated"); };

  return (
    <ResponsiveSheet open={locationOpen} onOpenChange={setLocationOpen} title="Choose location" testid="location-dialog">
      <h2 className="text-xl font-semibold tracking-tight text-slate-900">Choose your neighborhood</h2>
      <p className="mt-1 text-sm text-slate-500">We show shops within 10 km of this spot.</p>
      <div className="mt-5 space-y-3">
        <button data-testid="use-current-location-btn" onClick={useCurrent} disabled={locating}
          className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-card hover:border-slate-300 active:scale-[0.99] disabled:opacity-60 transition-[border-color,transform]">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-white"><LocateFixed className={`h-5 w-5 ${locating ? "animate-spin" : ""}`} /></span>
          <span>
            <span className="block text-sm font-semibold text-slate-900">{locating ? "Finding you…" : "Use Current GPS Location"}</span>
            <span className="block text-xs text-slate-500">Most accurate for nearby shops</span>
          </span>
        </button>
        {locationError && <p data-testid="location-error" role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{locationError}</p>}
        <label className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 focus-within:border-slate-400 focus-within:bg-white transition-colors">
          <Search className="h-4 w-4 text-slate-400" />
          <input ref={inputRef} data-testid="location-search-input" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search neighborhood or pincode" className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
        </label>
        {results.length > 0 && (
          <ul data-testid="location-results" className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {results.map((r, i) => (
              <li key={i}>
                <button data-testid={`location-result-${i}`} onClick={() => { setDraft(r); setResults([]); setQuery(""); }} className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-slate-50">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><span className="line-clamp-2 text-sm text-slate-700">{r.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft?.lat != null && (
          <>
            <RadiusPreview lat={draft.lat} lng={draft.lng} />
            <p data-testid="location-draft-label" className="flex items-start gap-2 text-sm text-slate-600"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span className="line-clamp-2">{draft.label}</span></p>
          </>
        )}
        <Btn data-testid="location-save-btn" disabled={draft?.lat == null} onClick={save} className="h-12 w-full">Confirm location</Btn>
      </div>
    </ResponsiveSheet>
  );
}
