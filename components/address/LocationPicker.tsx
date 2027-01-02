"use client";

import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

type Coordinates = { latitude: number; longitude: number };
type Suggestion = { id: string; label: string; latitude: number; longitude: number };
const API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;
const DEFAULT_CENTER: [number, number] = [0, 0];
const TILE_URL = `https://maps.geoapify.com/v1/tile/osm-bright-smooth/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(API_KEY || "")}`;
const LOCATION_CACHE_MAX_AGE = 30 * 60 * 1000;
let currentLocationCache: { coordinates: Coordinates; savedAt: number } | null = null;
const reverseAddressCache = new Map<string, string>();

function coordinateKey(coordinates: Coordinates) {
  return `${coordinates.latitude.toFixed(6)},${coordinates.longitude.toFixed(6)}`;
}

function getCachedLocation() {
  if (
    !currentLocationCache ||
    Date.now() - currentLocationCache.savedAt > LOCATION_CACHE_MAX_AGE ||
    !validCoordinates(currentLocationCache.coordinates)
  ) {
    currentLocationCache = null;
    return null;
  }
  return currentLocationCache.coordinates;
}

const markerIcon = L.divIcon({
  className: "protein-location-marker",
  html: '<span aria-hidden="true"></span>',
  iconSize: [32, 40],
  iconAnchor: [16, 38],
});

function validCoordinates(value?: Coordinates | null) {
  return Boolean(
    value &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    value.longitude >= -180 &&
    value.longitude <= 180,
  );
}

function MoveMap({ coordinates }: { coordinates: Coordinates | null }) {
  const map = useMap();
  useEffect(() => {
    if (coordinates && validCoordinates(coordinates))
      map.flyTo([coordinates.latitude, coordinates.longitude], 18, { duration: 0.5 });
  }, [coordinates, map]);
  return null;
}

function MapClick({ onSelect }: { onSelect: (coordinates: Coordinates) => void }) {
  useMapEvents({
    click: (event) => onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng }),
  });
  return null;
}

function InvalidateMapSize() {
  const map = useMap();

  useEffect(() => {
    const invalidate = () => map.invalidateSize({ pan: false });
    const initialTimer = window.setTimeout(invalidate, 0);
    const animationFrame = window.requestAnimationFrame(invalidate);
    const container = map.getContainer().parentElement;
    const observer =
      typeof ResizeObserver !== "undefined" && container ? new ResizeObserver(invalidate) : null;

    observer?.observe(container!);
    window.addEventListener("resize", invalidate);
    return () => {
      window.clearTimeout(initialTimer);
      window.cancelAnimationFrame(animationFrame);
      observer?.disconnect();
      window.removeEventListener("resize", invalidate);
    };
  }, [map]);

  return null;
}

export default function LocationPicker({
  value,
  onChange,
  onConfirm,
  autoDetectLocation = true,
}: {
  value: Coordinates | null;
  onChange: (coordinates: Coordinates, label?: string) => void;
  onConfirm: () => void;
  autoDetectLocation?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tileError, setTileError] = useState("");
  const [error, setError] = useState("");
  const [selectedCoordinates, setSelectedCoordinates] = useState<Coordinates | null>(() =>
    validCoordinates(value) ? value : autoDetectLocation ? getCachedLocation() : null,
  );
  const [selectedLabel, setSelectedLabel] = useState(() => {
    const initialCoordinates = validCoordinates(value)
      ? value
      : autoDetectLocation
        ? getCachedLocation()
        : null;
    return initialCoordinates
      ? reverseAddressCache.get(coordinateKey(initialCoordinates)) || ""
      : "";
  });
  const autoLocateAttempted = useRef(false);
  const initialReverseLookup = useRef(false);
  const mountedRef = useRef(false);
  const gpsRequestRef = useRef<{ id: number; timer: number } | null>(null);
  const gpsRequestId = useRef(0);
  const geocodeRequestId = useRef(0);
  const mapHostRef = useRef<HTMLDivElement>(null);

  const cancelPendingGps = () => {
    if (!gpsRequestRef.current) return;
    window.clearTimeout(gpsRequestRef.current.timer);
    gpsRequestRef.current = null;
    gpsRequestId.current += 1;
    setLocating(false);
  };

  const reverseGeocode = useCallback(
    async (coordinates: Coordinates) => {
      const key = coordinateKey(coordinates);
      const cachedAddress = reverseAddressCache.get(key);
      if (cachedAddress) {
        initialReverseLookup.current = true;
        setSelectedLabel(cachedAddress);
        setReverseGeocoding(false);
        onChange(coordinates, cachedAddress);
        return;
      }
      if (!API_KEY) {
        onChange(coordinates);
        return;
      }
      const requestId = ++geocodeRequestId.current;
      initialReverseLookup.current = true;
      setSelectedLabel("");
      setReverseGeocoding(true);
      try {
        const response = await fetch(
          `https://api.geoapify.com/v1/geocode/reverse?lat=${coordinates.latitude}&lon=${coordinates.longitude}&format=json&apiKey=${API_KEY}`,
        );
        if (!response.ok) throw new Error("Reverse geocoding failed");
        const data = (await response.json()) as { results?: Array<{ formatted?: string }> };
        if (!mountedRef.current || requestId !== geocodeRequestId.current) return;
        const label = data.results?.[0]?.formatted || "";
        if (label) {
          reverseAddressCache.set(key, label);
          if (reverseAddressCache.size > 50)
            reverseAddressCache.delete(reverseAddressCache.keys().next().value!);
        }
        setSelectedLabel(label);
        onChange(coordinates, label);
      } catch {
        if (!mountedRef.current || requestId !== geocodeRequestId.current) return;
        setError("We could not resolve that location. You can move the pin and try again.");
        onChange(coordinates);
      } finally {
        if (mountedRef.current && requestId === geocodeRequestId.current)
          setReverseGeocoding(false);
      }
    },
    [onChange],
  );

  useEffect(() => {
    if (
      !initialReverseLookup.current &&
      validCoordinates(selectedCoordinates) &&
      !selectedLabel &&
      API_KEY
    ) {
      void reverseGeocode(selectedCoordinates!);
    }
  }, [reverseGeocode, selectedCoordinates, selectedLabel]);

  useEffect(() => {
    if (!query.trim() || query.trim().length < 3 || !API_KEY) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setError("");
      try {
        const response = await fetch(
          `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(query)}&limit=5&apiKey=${API_KEY}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Search failed");
        const data = (await response.json()) as {
          features?: Array<{
            properties?: { place_id?: string; formatted?: string; lat?: number; lon?: number };
          }>;
        };
        setSuggestions(
          (data.features || [])
            .map((feature) => feature.properties)
            .filter((item): item is NonNullable<typeof item> =>
              Boolean(
                item &&
                typeof item.lat === "number" &&
                typeof item.lon === "number" &&
                item.formatted,
              ),
            )
            .map((item) => ({
              id: item.place_id || item.formatted!,
              label: item.formatted!,
              latitude: item.lat!,
              longitude: item.lon!,
            })),
        );
      } catch (reason) {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Unable to search locations.");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const selectSuggestion = (suggestion: Suggestion) => {
    cancelPendingGps();
    setSuggestions([]);
    setQuery(suggestion.label);
    setSelectedLabel(suggestion.label);
    const coordinates = { latitude: suggestion.latitude, longitude: suggestion.longitude };
    setSelectedCoordinates(coordinates);
    onChange(coordinates, suggestion.label);
  };

  const requestCurrentLocation = useCallback(
    (fresh = false) => {
      if (gpsRequestRef.current) return;
      if (!navigator.geolocation) {
        setError("Your browser does not support location access.");
        setLocating(false);
        return;
      }
      const requestId = ++gpsRequestId.current;
      setLocating(true);
      setError("");
      const finish = (message?: string) => {
        if (!mountedRef.current || gpsRequestRef.current?.id !== requestId) return;
        window.clearTimeout(gpsRequestRef.current.timer);
        gpsRequestRef.current = null;
        setLocating(false);
        if (message) setError(message);
      };
      const timer = window.setTimeout(
        () => finish("Location detection timed out. You can retry or search for your address."),
        12500,
      );
      gpsRequestRef.current = { id: requestId, timer };
      try {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (!mountedRef.current || gpsRequestRef.current?.id !== requestId) return;
            const coordinates = {
              latitude: Number(coords.latitude.toFixed(6)),
              longitude: Number(coords.longitude.toFixed(6)),
            };
            currentLocationCache = { coordinates, savedAt: Date.now() };
            setSelectedLabel("");
            setSelectedCoordinates(coordinates);
            onChange(coordinates);
            void reverseGeocode(coordinates);
            finish();
          },
          (reason) => {
            finish(
              reason.code === reason.PERMISSION_DENIED
                ? "Location permission was denied. Allow location access or search for your address."
                : reason.code === reason.TIMEOUT
                  ? "Location detection timed out. You can retry or search for your address."
                  : "Your position is unavailable right now. You can retry or search for your address.",
            );
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: fresh ? 0 : 30000 },
        );
      } catch {
        finish("Location could not be requested. You can retry or search for your address.");
      }
    },
    [onChange, reverseGeocode],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (gpsRequestRef.current) window.clearTimeout(gpsRequestRef.current.timer);
      gpsRequestRef.current = null;
      gpsRequestId.current += 1;
      geocodeRequestId.current += 1;
    };
  }, []);

  useEffect(() => {
    if (
      !autoDetectLocation ||
      validCoordinates(value) ||
      validCoordinates(selectedCoordinates) ||
      autoLocateAttempted.current
    )
      return;
    const timer = window.setTimeout(() => {
      // Mark the attempt only when this effect's work actually runs. React
      // Strict Mode cancels the first mount effect before its timer fires.
      autoLocateAttempted.current = true;
      if (navigator.geolocation) {
        setLocating(true);
        requestCurrentLocation();
      } else {
        setError(
          "Location is unavailable in this browser. Search for an address or use the map to choose a location.",
        );
        setLocating(false);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoDetectLocation, requestCurrentLocation, selectedCoordinates, value]);

  useEffect(() => {
    const host = mapHostRef.current;
    if (!host) return;
    let cancelled = false;
    const markReadyWhenMeasured = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!cancelled && width > 0 && height > 0) {
        setMapReady(true);
        window.clearInterval(poll);
      }
    };
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(markReadyWhenMeasured) : null;
    observer?.observe(host);
    const frame = window.requestAnimationFrame(markReadyWhenMeasured);
    const poll = window.setInterval(markReadyWhenMeasured, 100);
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearInterval(poll);
    };
  }, []);

  const updateMarker = (coordinates: Coordinates) => {
    cancelPendingGps();
    setError("");
    setSelectedLabel("");
    setSelectedCoordinates(coordinates);
    onChange(coordinates);
    void reverseGeocode(coordinates);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-brand-forest" />
        <Input
          value={query}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setQuery(nextQuery);
            setSuggestions([]);
            setError("");
            setSearching(Boolean(API_KEY && nextQuery.trim().length >= 3));
          }}
          placeholder="Search area, street, building or landmark"
          className="pl-9 pr-9"
          aria-label="Search delivery location"
        />
        {searching && (
          <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-brand-forest" />
        )}
        {!searching && query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSuggestions([]);
            }}
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center text-brand-muted"
            aria-label="Clear location search"
          >
            <X size={15} />
          </button>
        )}
        {suggestions.length > 0 && (
          <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-brand-border bg-white p-1 shadow-lg">
            {suggestions.map((suggestion) => (
              <button
                type="button"
                key={suggestion.id}
                onClick={() => selectSuggestion(suggestion)}
                className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm text-brand-charcoal hover:bg-brand-forest/5"
              >
                {suggestion.label}
              </button>
            ))}
          </div>
        )}
        {API_KEY &&
          query.trim().length >= 3 &&
          selectedLabel !== query &&
          !searching &&
          !error &&
          suggestions.length === 0 && (
            <p className="absolute z-20 mt-1 w-full rounded-xl border border-brand-border bg-white px-3 py-3 text-sm text-brand-muted shadow-lg">
              No matching locations found.
            </p>
          )}
      </div>
      <button
        type="button"
        onClick={() => requestCurrentLocation(true)}
        disabled={locating}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-forest px-4 text-sm font-semibold text-brand-forest"
      >
        {locating ? <Loader2 className="animate-spin" size={16} /> : <LocateFixed size={16} />}{" "}
        {locating ? "Detecting your location..." : "Use Current Location"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!API_KEY && (
        <p role="alert" className="text-sm text-destructive">
          Location search is not configured.
        </p>
      )}
      <div
        ref={mapHostRef}
        className="relative z-0 h-64 w-full overflow-hidden rounded-xl border border-brand-border"
      >
        {!mapReady && (
          <div className="grid h-full place-items-center bg-brand-cream text-sm text-brand-muted">
            Preparing map...
          </div>
        )}
        {mapReady && (
          <MapContainer
            center={
              selectedCoordinates
                ? [selectedCoordinates.latitude, selectedCoordinates.longitude]
                : DEFAULT_CENTER
            }
            zoom={selectedCoordinates ? 18 : 2}
            scrollWheelZoom
            className="h-full w-full"
          >
            <TileLayer
              attribution='Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url={TILE_URL}
              noWrap
              tms={false}
              updateWhenIdle
              keepBuffer={2}
              eventHandlers={{
                tileerror: () =>
                  setTileError(
                    "Some map tiles could not be loaded. Check your connection or map configuration.",
                  ),
                load: () => setTileError(""),
              }}
            />
            <InvalidateMapSize />
            <MoveMap coordinates={selectedCoordinates} />
            <MapClick onSelect={updateMarker} />
            {selectedCoordinates && (
              <Marker
                position={[selectedCoordinates.latitude, selectedCoordinates.longitude]}
                icon={markerIcon}
                draggable
                eventHandlers={{
                  dragend: (event) => {
                    const marker = event.target as L.Marker;
                    const position = marker.getLatLng();
                    updateMarker({ latitude: position.lat, longitude: position.lng });
                  },
                }}
              />
            )}
          </MapContainer>
        )}
      </div>
      {tileError && (
        <p role="alert" className="text-sm text-destructive">
          {tileError}
        </p>
      )}
      <p className="text-xs text-brand-muted">Move the pin to your exact delivery location.</p>
      {reverseGeocoding && (
        <p className="flex items-center gap-2 text-xs text-brand-muted">
          <Loader2 size={14} className="animate-spin text-brand-forest" /> Finding the address for
          this location...
        </p>
      )}
      {!reverseGeocoding && selectedLabel && (
        <p className="text-xs text-brand-muted">{selectedLabel}</p>
      )}
      {!reverseGeocoding && selectedCoordinates && !selectedLabel && (
        <p className="text-xs text-brand-muted">
          Location selected. Confirm it to use this delivery point.
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          if (selectedCoordinates) onChange(selectedCoordinates, selectedLabel || undefined);
          onConfirm();
        }}
        disabled={!selectedCoordinates}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-gold px-4 text-sm font-semibold text-brand-charcoal disabled:cursor-not-allowed disabled:opacity-50"
      >
        <MapPin size={16} /> Confirm Location
      </button>
    </div>
  );
}
