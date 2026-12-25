import { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search, Check } from "lucide-react";
import { toast } from "sonner";
import { useShop } from "@/context/ShopContext";
import { getMapsKey, loadMaps, staticMap } from "@/lib/maps";
import { Btn } from "@/components/Primitives";
import ResponsiveSheet from "@/components/ResponsiveSheet";

const RadiusPreview = ({ lat, lng }) => {
  const [key, setKey] = useState("");
  const [staticFailed, setStaticFailed] = useState(false);
  useEffect(() => { setStaticFailed(false); }, [lat, lng]);
  useEffect(() => { getMapsKey().then(setKey).catch(() => null); }, []);
  const src = !staticFailed ? staticMap(lat, lng, { zoom: 11, key }) : null;
  const osmSrc = lat != null && lng != null
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(`${lng - 0.045},${lat - 0.03},${lng + 0.045},${lat + 0.03}`)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`
    : null;
  return (
    <div data-testid="radius-preview" className="relative aspect-[2/1] overflow-hidden rounded-2xl border border-[#CFD6D4] bg-[#DDE3E1]">
      {src ? (
        <img src={src} alt="Delivery radius" onError={() => setStaticFailed(true)} className="h-full w-full object-cover" />
      ) : osmSrc ? (
        <iframe title="Neighborhood map" src={osmSrc} className="pointer-events-none h-full w-full border-0" loading="lazy" />
      ) : null}
      <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-[#E59500]/45 bg-[#E59500]/[0.05]" />
      <span className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E59500] ring-4 ring-[#F7F8F7]" />
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-[#F7F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#22252A] shadow-card">Within 10 km</span>
    </div>
  );
};

const searchOsm = (q) =>
  fetch(`https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => (Array.isArray(rows) ? rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng)) : []));

const reverseGeocodeOsm = async (lat, lng) => {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`, { headers: { Accept: "application/json" } });
    if (!res.ok) return "";
    const osm = await res.json();
    return osm?.display_name || "";
  } catch {
    return "";
  }
};

export default function LocationPicker() {
  const { location, setLocation, locationOpen, setLocationOpen } = useShop();
  const [draft, setDraft] = useState(location);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [mapsUnavailable, setMapsUnavailable] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (locationOpen) {
      setDraft(location);
      setQuery("");
      setResults([]);
      setLocationError("");
      setMapsUnavailable(false);
      setSearching(false);
    }
  }, [locationOpen, location]);

  useEffect(() => {
    if (!locationOpen) return;
    let ac;
    let active = true;
    const t = setTimeout(() => {
      getMapsKey().then((k) => {
        if (!active) return null;
        if (!k) { setMapsUnavailable(true); return null; }
        return loadMaps().then((g) => {
          if (!active || !inputRef.current || !g?.maps?.places?.Autocomplete) {
            setMapsUnavailable(true);
            return;
          }
          ac = new g.maps.places.Autocomplete(inputRef.current, { componentRestrictions: { country: "in" }, fields: ["formatted_address", "geometry", "name"] });
          ac.addListener("place_changed", () => {
            const p = ac.getPlace();
            if (!p?.geometry?.location) return;
            setDraft({ label: p.formatted_address || p.name, lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
            setResults([]);
            setLocationError("");
          });
        });
      }).catch(() => {
        if (active) setMapsUnavailable(true);
      });
    }, 120);
    return () => {
      active = false;
      clearTimeout(t);
      if (ac) window.google?.maps?.event?.clearInstanceListeners(ac);
    };
  }, [locationOpen]);

  const runSearch = async (text = query) => {
    const clean = String(text || "").trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    setLocationError("");
    try {
      const rows = await searchOsm(clean);
      setResults(rows);
      if (!rows.length) {
        setLocationError("No matching areas found. Try a neighborhood name or pincode.");
      }
    } catch {
      setResults([]);
      setLocationError("Could not search locations right now. Try GPS or retry.");
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 3) { setResults([]); return; }
    // Always fall back to OpenStreetMap search so typing works even if Google Places fails silently
    const delay = mapsUnavailable ? 350 : 650;
    const t = setTimeout(() => {
      searchOsm(clean).then((rows) => {
        if (Array.isArray(rows) && rows.length) setResults(rows);
      }).catch(() => {});
    }, delay);
    return () => clearTimeout(t);
  }, [query, mapsUnavailable]);

  const resolveCoordsLabel = async (lat, lng) => {
    let label = `Current location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    try {
      const k = await getMapsKey();
      if (k) {
        const g = await loadMaps();
        if (g?.maps?.Geocoder) {
          const { results: r } = await new g.maps.Geocoder().geocode({ location: { lat, lng } });
          if (r?.[0]?.formatted_address) return r[0].formatted_address;
        }
      }
    } catch { /* fall through to OSM reverse geocoding */ }
    const osmLabel = await reverseGeocodeOsm(lat, lng);
    return osmLabel || label;
  };

  const getPosition = (options) =>
    new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

  const useCurrent = async () => {
    if (!navigator.geolocation) {
      toast.error("Location isn't available on this device");
      return;
    }
    setLocating(true);
    setLocationError("");
    try {
      let pos;
      try {
        pos = await getPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
      } catch (firstErr) {
        if (firstErr?.code === 1) throw firstErr;
        // Fallback to faster network/Wi-Fi accuracy on phones/indoor devices
        pos = await getPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
      }
      const { latitude, longitude } = pos.coords;
      const label = await resolveCoordsLabel(latitude, longitude);
      setDraft({ label, lat: latitude, lng: longitude });
      setResults([]);
      setLocationError("");
    } catch (error) {
      const messages = {
        1: "Location access is blocked. Allow it in your browser or app settings, then try again.",
        2: "Your device could not determine its location. Turn on Location or search for your area.",
        3: "Location lookup timed out. Search for your neighborhood or pincode below.",
      };
      setLocationError(messages[error?.code] || "We couldn't get your location. Search for your neighborhood instead.");
    } finally {
      setLocating(false);
    }
  };

  const save = () => {
    if (draft?.lat == null || draft?.lng == null) return;
    setLocation(draft);
    setLocationOpen(false);
    toast.success("Location updated");
  };

  return (
    <ResponsiveSheet open={locationOpen} onOpenChange={setLocationOpen} title="Choose location" testid="location-dialog">
      <h2 className="font-display text-xl font-semibold tracking-tight text-[#22252A]">Choose your area</h2>
      <p className="mt-1 text-sm text-[#707268]">We show shops &amp; street carts within 10 km.</p>
      <div className="mt-4 space-y-3">
        <button type="button" data-testid="use-current-location-btn" onClick={useCurrent} disabled={locating}
          className="flex w-full items-center gap-3 rounded-xl border border-[#DDD8D0] bg-[#F8F7F5] p-3 text-left hover:bg-[#F0EDE8] active:scale-[0.99] disabled:opacity-60 transition-[background-color,transform]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#1F1D1A] text-[#F7F8F7]"><LocateFixed className={`h-5 w-5 ${locating ? "animate-spin" : ""}`} /></span>
          <span>
            <span className="block text-sm font-semibold text-[#22252A]">{locating ? "Finding you…" : "Use Current GPS Location"}</span>
            <span className="block text-xs text-[#707268]">Tap once to detect automatically</span>
          </span>
        </button>

        <form
          onSubmit={(e) => { e.preventDefault(); runSearch(); }}
          className="flex h-11 items-center gap-2 rounded-lg border border-[#D8D3CC] bg-[#F7F8F7] pl-3 pr-1.5 focus-within:border-[#5C4D3E] transition-colors"
        >
          <Search className="h-4 w-4 shrink-0 text-[#4E5659]" />
          <input ref={inputRef} data-testid="location-search-input" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Area name or pincode" className="w-full bg-transparent text-sm text-[#22252A] outline-none placeholder:text-[#A89C8B]" />
          <button
            type="submit"
            disabled={searching || query.trim().length < 2}
            className="h-9 shrink-0 rounded-lg bg-[#22252A] px-3 text-xs font-semibold text-[#F7F8F7] hover:bg-[#2E333A] disabled:opacity-40"
          >
            {searching ? "…" : "Search"}
          </button>
        </form>

        {locationError && <p data-testid="location-error" role="alert" className="rounded-xl bg-[#ECD7D2] px-3 py-2 text-xs leading-5 text-[#8B3E38]">{locationError}</p>}

        {results.length > 0 && (
          <ul data-testid="location-results" className="max-h-56 divide-y divide-[#D6DDDB] overflow-y-auto rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7]">
            {results.map((r, i) => (
              <li key={`${r.lat}-${r.lng}-${i}`}>
                <button type="button" data-testid={`location-result-${i}`} onClick={() => { setDraft(r); setResults([]); setQuery(""); setLocationError(""); }} className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-[#E8ECEB]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#5C4D3E]" /><span className="line-clamp-2 text-sm text-[#1F1D1A]">{r.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft?.lat != null && (
          <>
            <RadiusPreview lat={draft.lat} lng={draft.lng} />
            <p data-testid="location-draft-label" className="flex items-start gap-2 text-sm text-[#43533B]"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#43533B]" /><span className="line-clamp-2">{draft.label}</span></p>
          </>
        )}
        <Btn data-testid="location-save-btn" disabled={draft?.lat == null} onClick={save} className="h-12 w-full">Confirm location</Btn>
      </div>
    </ResponsiveSheet>
  );
}
