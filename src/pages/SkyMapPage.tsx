import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { Body, Illumination } from "astronomy-engine";
import { Telescope, Compass, Map as MapIcon } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";
import useSkyCatalog from "@/features/skymap/useSkyCatalog";
import SkyMapView from "@/features/skymap/SkyMapView";
import SkyImmersiveView from "@/features/skymap/immersive/SkyImmersiveView";
import SkySearch from "@/features/skymap/SkySearch";
import SkyControls from "@/features/skymap/SkyControls";
import SkyObjectCard from "@/features/skymap/SkyObjectCard";
import { useFullscreen } from "@/features/skymap/useFullscreen";
import { buildSearchIndex, type SearchEntry } from "@/features/skymap/search";
import { resolveSkyObject } from "@/features/skymap/objectDetails";
import {
  DEFAULT_SKY_LAYERS,
  type SkyLayers,
  type SkyObjectEntry,
  type SkyObjectRegistry,
} from "@/features/skymap/types";
import {
  advanceTimeOffset,
  PLAY_INTERVAL_MS,
  TIME_RANGE_MINUTES,
} from "@/features/skymap/timeTravel";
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
  const {
    bright,
    full,
    dso,
    constellations,
    showers,
    loading,
    error,
  } = useSkyCatalog();
  const stars = full ?? bright;

  const [layers, setLayers] = useState<SkyLayers>(DEFAULT_SKY_LAYERS);
  const [offsetMinutes, setOffsetMinutes] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [dim, setDim] = useState(1);

  const simulatedNow = useMemo(
    () => new Date(now.getTime() + offsetMinutes * 60_000),
    [now, offsetMinutes],
  );

  // Advance the sky one 15-minute tick while Play is active, and stop at
  // the end of the ±7-day scrubber range.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setOffsetMinutes((value) => advanceTimeOffset(value));
    }, PLAY_INTERVAL_MS);
    return () => clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (playing && offsetMinutes >= TIME_RANGE_MINUTES) setPlaying(false);
  }, [playing, offsetMinutes]);

  const resetTime = useCallback(() => {
    setPlaying(false);
    setOffsetMinutes(0);
  }, []);

  const toggleLayer = useCallback((key: keyof SkyLayers) => {
    setLayers((previous) => ({ ...previous, [key]: !previous[key] }));
  }, []);

  const handlePlayingChange = useCallback(
    (next: boolean) => {
      // Pressing Play at the end of the range wraps back to the start.
      if (next && offsetMinutes >= TIME_RANGE_MINUTES) {
        setOffsetMinutes(-TIME_RANGE_MINUTES);
      }
      setPlaying(next);
    },
    [offsetMinutes],
  );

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

  // Fullscreen the sky itself, not the whole page, so the controls stay out.
  const skyViewRef = useRef<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen(skyViewRef);

  const bodies = useMemo(() => {
    try {
      const elevM = outlet?.elevationM ?? 0;
      const sun = calcSunPosition(
        loc.latitude,
        loc.longitude,
        simulatedNow,
        elevM,
      );
      const moon = calcMoonPosition(
        loc.latitude,
        loc.longitude,
        simulatedNow,
        elevM,
      );
      const moonIllum = Illumination(Body.Moon, simulatedNow);
      const planets = calcPlanetData(
        loc.latitude,
        loc.longitude,
        simulatedNow,
        simulatedNow,
        elevM,
      ).map((p) => ({
        name: p.name,
        alt: p.altitude,
        az: p.azimuth,
        phaseFraction: p.phaseFraction,
        phaseAngle: p.phaseAngle,
      }));
      return {
        sun: { alt: sun.altitude, az: sun.azimuth },
        moon: {
          alt: moon.altitude,
          az: moon.azimuth,
          phaseFraction: moonIllum.phase_fraction,
          phaseAngle: moonIllum.phase_angle,
        },
        planets,
      };
    } catch {
      return {
        sun: null,
        moon: null,
        planets: [] as Array<{
          name: string;
          alt: number;
          az: number;
          phaseFraction: number;
          phaseAngle: number;
        }>,
      };
    }
  }, [
    loc.latitude,
    loc.longitude,
    simulatedNow,
    outlet?.elevationM,
  ]);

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
    for (const shower of showers) {
      registry[shower.id] = {
        type: "meteor_shower",
        name: shower.name,
        ra: shower.ra,
        dec: shower.dec,
        activity: shower.activity,
      };
    }
    return { objects: registry };
  }, [bodies.planets, showers]);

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
      now: simulatedNow,
    });
  }, [
    selectedEntry,
    stars,
    dso,
    constellations,
    bodies,
    loc.latitude,
    loc.longitude,
    simulatedNow,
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

  const skyFilter = nightMode
    ? `brightness(${dim}) sepia(1) saturate(4) hue-rotate(-50deg)`
    : dim < 1
      ? `brightness(${dim})`
      : undefined;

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
                : `${stars.length} stars · ${dso.length} deep-sky objects · ${constellations.length} constellations · ${showers.length} meteor showers · for ${loc.name}`}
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
            <SkyControls
              layers={layers}
              onToggleLayer={toggleLayer}
              offsetMinutes={offsetMinutes}
              onOffsetChange={setOffsetMinutes}
              playing={playing}
              onPlayingChange={handlePlayingChange}
              onResetTime={resetTime}
              simulatedNow={simulatedNow}
              nightMode={nightMode}
              onNightModeChange={setNightMode}
              dim={dim}
              onDimChange={setDim}
            />
          )}
          {!loading && !error && (
            <div
              ref={skyViewRef}
              className={`sky-fullscreen ${
                fullscreen.fallback
                  ? "fixed inset-0 z-[100] flex flex-col bg-slate-950"
                  : "relative"
              }`}
            >
              <div
                className={fullscreen.active ? "h-full" : undefined}
                style={skyFilter ? { filter: skyFilter } : undefined}
              >
                {viewMode === "immersive" ? (
                  <SkyImmersiveView
                    stars={stars}
                    constellations={constellations}
                    dso={dso}
                    showers={showers}
                    planets={bodies.planets}
                    sun={bodies.sun}
                    moon={bodies.moon}
                    latitude={loc.latitude}
                    longitude={loc.longitude}
                    now={simulatedNow}
                    layers={layers}
                    selectedId={selectedId}
                    focus={focusRequest}
                    onSelect={handleViewSelect}
                    fullscreen={fullscreen.active}
                    onToggleFullscreen={() => void fullscreen.toggle()}
                  />
                ) : (
                  <SkyMapView
                    stars={stars}
                    constellations={constellations}
                    dso={dso}
                    showers={showers}
                    planets={bodies.planets}
                    sun={bodies.sun}
                    moon={bodies.moon}
                    latitude={loc.latitude}
                    longitude={loc.longitude}
                    now={simulatedNow}
                    layers={layers}
                    selectedId={selectedId}
                    onSelect={handleViewSelect}
                    fullscreen={fullscreen.active}
                    onToggleFullscreen={() => void fullscreen.toggle()}
                  />
                )}
              </div>
              {details && (
                <div className="pointer-events-none absolute inset-x-2 bottom-16 z-40 flex justify-center sm:inset-x-auto sm:right-3 sm:bottom-16 sm:justify-end">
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
              <span className="h-1.5 w-1.5 rounded-full bg-amber-200/35" />
              Below horizon — dimmed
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
            <span className="inline-flex items-center gap-1.5">
              <span className="font-mono text-[11px] text-orange-400">✶</span>
              Meteor radiant
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-px w-4 border-t border-dashed border-sky-400/70" />
              Ecliptic
            </span>
          </div>
          {viewMode === "top-down" && (
            <p className="text-base-content/40 mt-3 text-center text-[11px] leading-relaxed">
              Centre is straight up (zenith); the ring is the horizon, and the
              faint band outside it is below the horizon. Drag or use ← → to
              rotate the sky. Hover or tap any dot to identify it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
