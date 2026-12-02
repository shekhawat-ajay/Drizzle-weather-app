import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { Telescope, Compass, Map as MapIcon } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";
import useSkyCatalog from "@/features/skymap/useSkyCatalog";
import SkyMapView from "@/features/skymap/SkyMapView";
import SkyImmersiveView from "@/features/skymap/immersive/SkyImmersiveView";
import SkySearch from "@/features/skymap/SkySearch";
import SkyObjectCard from "@/features/skymap/SkyObjectCard";
import { buildSearchIndex, type SearchEntry } from "@/features/skymap/search";
import { resolveSkyObject } from "@/features/skymap/objectDetails";
import type {
  SkyObjectEntry,
  SkyObjectRegistry,
} from "@/features/skymap/types";
import {
  calcMoonPosition,
  calcPlanetData,
  calcSunPosition,
} from "@/utils/astronomy";

interface FocusRequest {
  id: string;
  nonce: number;
}

function useNowTick(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export default function SkyMapPage() {
  const outlet = useOutletContext<AstronomyOutletContext>();
  const { location } = use(LocationContext) as unknown as {
    location: ResultType;
  };
  const loc = outlet?.location ?? location;
  const now = useNowTick();
  const { bright, full, dso, constellations, loading, error } = useSkyCatalog();
  const stars = full ?? bright;

  // Phones and tablets start in the immersive view; desktops keep the
  // top-down planisphere, which reads better on a large screen.
  const [viewMode, setViewMode] = useState<"immersive" | "top-down">(() => {
    if (typeof window === "undefined") return "top-down";
    return window.matchMedia("(pointer: coarse)").matches
      ? "immersive"
      : "top-down";
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);

  const bodies = useMemo(() => {
    try {
      const elevM = outlet?.elevationM ?? 0;
      const sun = calcSunPosition(loc.latitude, loc.longitude, now, elevM);
      const moon = calcMoonPosition(loc.latitude, loc.longitude, now, elevM);
      const planets = calcPlanetData(
        loc.latitude,
        loc.longitude,
        now,
        now,
        elevM,
      ).map((p) => ({
        name: p.name,
        alt: p.altitude,
        az: p.azimuth,
      }));
      return {
        sun: { alt: sun.altitude, az: sun.azimuth },
        moon: { alt: moon.altitude, az: moon.azimuth },
        planets,
      };
    } catch {
      return {
        sun: null,
        moon: null,
        planets: [] as Array<{ name: string; alt: number; az: number }>,
      };
    }
  }, [loc.latitude, loc.longitude, now, outlet?.elevationM]);

  // The catalog search needs the same solar-system bodies the views draw, so
  // synthesize a small registry alongside the static star/DSO entries.
  const objects = useMemo<SkyObjectRegistry>(() => {
    const registry: Record<string, SkyObjectEntry> = {
      "planet/sun": { type: "planet", name: "Sun" },
      "planet/moon": { type: "planet", name: "Moon" },
    };
    for (const planet of bodies.planets) {
      registry[`planet/${planet.name.toLowerCase()}`] = {
        type: "planet",
        name: planet.name,
      };
    }
    return { objects: registry };
  }, [bodies.planets]);

  const searchIndex = useMemo(
    () =>
      buildSearchIndex({
        stars,
        dso,
        constellations,
        objects,
      }),
    [stars, dso, constellations, objects],
  );

  const selectedEntry = useMemo(
    () =>
      selectedId
        ? (searchIndex.entries.find((entry) => entry.id === selectedId) ?? null)
        : null,
    [searchIndex, selectedId],
  );

  const details = useMemo(() => {
    if (!selectedEntry) return null;
    return resolveSkyObject(selectedEntry, {
      stars,
      dso,
      constellations,
      planets: bodies.planets,
      sun: bodies.sun,
      moon: bodies.moon,
      latitude: loc.latitude,
      longitude: loc.longitude,
      now,
    });
  }, [
    selectedEntry,
    stars,
    dso,
    constellations,
    bodies,
    loc.latitude,
    loc.longitude,
    now,
  ]);

  const handleViewSelect = useCallback((id: string | null) => {
    setSelectedId(id);
  }, []);

  const handleSearchSelect = useCallback((entry: SearchEntry) => {
    setSelectedId(entry.id);
    setFocusRequest((previous) => ({
      id: entry.id,
      nonce: (previous?.nonce ?? 0) + 1,
    }));
  }, []);

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12">
        <div className="card border-base-content/5 bg-base-200 border p-5">
          <SectionHeader
            icon={Telescope}
            label="Sky Map — live sky"
            color="text-primary"
          />
          <p className="text-base-content/50 mb-4 text-xs">
            {loading
              ? "Loading catalog…"
              : error
                ? `Catalog failed to load: ${error}`
                : `${stars.length} stars · ${dso.length} deep-sky objects · ${constellations.length} constellations · for ${loc.name}`}
          </p>
          <div className="mb-3 flex justify-center">
            <div
              className="border-base-content/10 bg-base-300 inline-flex rounded-full border p-0.5 text-[11px] font-medium"
              role="group"
              aria-label="Sky map view"
            >
              <button
                type="button"
                aria-pressed={viewMode === "immersive"}
                onClick={() => setViewMode("immersive")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors ${
                  viewMode === "immersive"
                    ? "bg-primary text-primary-content"
                    : "text-base-content/60 hover:text-base-content"
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                Point at sky
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "top-down"}
                onClick={() => setViewMode("top-down")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors ${
                  viewMode === "top-down"
                    ? "bg-primary text-primary-content"
                    : "text-base-content/60 hover:text-base-content"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Top-down
              </button>
            </div>
          </div>
          {!loading && !error && (
            <div className="mb-3">
              <SkySearch
                index={searchIndex}
                selectedId={selectedId}
                onSelect={handleSearchSelect}
              />
            </div>
          )}
          {!loading && !error && (
            <div className="relative">
              {viewMode === "immersive" ? (
                <SkyImmersiveView
                  stars={stars}
                  constellations={constellations}
                  dso={dso}
                  planets={bodies.planets}
                  sun={bodies.sun}
                  moon={bodies.moon}
                  latitude={loc.latitude}
                  longitude={loc.longitude}
                  now={now}
                  selectedId={selectedId}
                  focus={focusRequest}
                  onSelect={handleViewSelect}
                />
              ) : (
                <SkyMapView
                  stars={stars}
                  constellations={constellations}
                  dso={dso}
                  planets={bodies.planets}
                  sun={bodies.sun}
                  moon={bodies.moon}
                  latitude={loc.latitude}
                  longitude={loc.longitude}
                  now={now}
                  selectedId={selectedId}
                  onSelect={handleViewSelect}
                />
              )}
              {details && (
                <div className="pointer-events-none absolute inset-x-2 bottom-16 z-40 flex justify-center sm:inset-x-auto sm:right-3 sm:bottom-3 sm:justify-end">
                  <div className="w-full max-w-sm sm:w-80">
                    <SkyObjectCard
                      details={details}
                      onClose={() => setSelectedId(null)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="text-base-content/50 mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-200" />
              Stars — size = brightness
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-px w-4 bg-slate-400/60" />
              Constellation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-1.5 rotate-45 border border-violet-400/80" />
              Deep-sky object
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Planet
            </span>
          </div>
          {viewMode === "top-down" && (
            <p className="text-base-content/40 mt-3 text-center text-[11px] leading-relaxed">
              Centre is straight up (zenith); the rim is the horizon. Drag or
              use ← → to rotate the sky. Hover or tap any dot to identify it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
