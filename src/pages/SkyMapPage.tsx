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
import {
  buildSearchIndex,
  type SearchEntry,
  type SearchIndex,
} from "@/features/skymap/search";
import { resolveSkyObject } from "@/features/skymap/objectDetails";
import {
  DEFAULT_SKY_LAYERS,
  type SkyConstellation,
  type SkyDso,
  type SkyLayers,
  type SkyObjectEntry,
  type SkyObjectRegistry,
  type SkyShower,
  type SkyStar,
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

function getSkyFilter(nightMode: boolean, dim: number): string | undefined {
  if (nightMode) {
    return `brightness(${dim}) sepia(1) saturate(4) hue-rotate(-50deg)`;
  }
  if (dim < 1) return `brightness(${dim})`;
  return undefined;
}

function getCatalogStatus(
  loading: boolean,
  error: unknown,
  name: string,
): string {
  if (loading) return "Loading catalog…";
  if (error) return "Catalog unavailable";
  return name;
}

interface SkyPlanet {
  name: string;
  alt: number;
  az: number;
  angularDiameterDeg: number;
  phaseFraction: number;
  phaseAngle: number;
}

interface SkyBodies {
  sun: { alt: number; az: number; angularDiameterDeg: number } | null;
  moon: {
    alt: number;
    az: number;
    angularDiameterDeg: number;
    phaseFraction: number;
    phaseAngle: number;
  } | null;
  planets: SkyPlanet[];
}

function useSkyBodies(
  latitude: number,
  longitude: number,
  now: Date,
  elevationM: number,
): SkyBodies {
  return useMemo<SkyBodies>(() => {
    try {
      const sun = calcSunPosition(latitude, longitude, now, elevationM);
      const moon = calcMoonPosition(latitude, longitude, now, elevationM);
      const moonIllum = Illumination(Body.Moon, now);
      const planets = calcPlanetData(
        latitude,
        longitude,
        now,
        now,
        elevationM,
      ).map((planet) => ({
        name: planet.name,
        alt: planet.altitude,
        az: planet.azimuth,
        angularDiameterDeg: planet.angularDiameterDeg,
        phaseFraction: planet.phaseFraction,
        phaseAngle: planet.phaseAngle,
      }));
      return {
        sun: {
          alt: sun.altitude,
          az: sun.azimuth,
          angularDiameterDeg: sun.angularDiameterDeg,
        },
        moon: {
          alt: moon.altitude,
          az: moon.azimuth,
          angularDiameterDeg: moon.angularDiameterDeg,
          phaseFraction: moonIllum.phase_fraction,
          phaseAngle: moonIllum.phase_angle,
        },
        planets,
      };
    } catch {
      return { sun: null, moon: null, planets: [] };
    }
  }, [latitude, longitude, now, elevationM]);
}

function useSkySearchModel({
  stars,
  dso,
  constellations,
  showers,
  bodies,
  latitude,
  longitude,
  now,
  elevationM,
  timezone,
  selectedId,
}: {
  stars: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  showers: SkyShower[];
  bodies: SkyBodies;
  latitude: number;
  longitude: number;
  now: Date;
  elevationM: number;
  timezone?: string | undefined;
  selectedId: string | null;
}): {
  searchIndex: SearchIndex;
  details: ReturnType<typeof resolveSkyObject> | null;
} {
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
    () => buildSearchIndex({ stars, dso, constellations, objects }),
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
      latitude,
      longitude,
      now,
      elevationM,
      timezone,
    });
  }, [
    selectedEntry,
    stars,
    dso,
    constellations,
    bodies,
    latitude,
    longitude,
    now,
    elevationM,
    timezone,
  ]);

  return { searchIndex, details };
}

function ViewModeToggle({
  viewMode,
  onChange,
}: {
  viewMode: "immersive" | "top-down";
  onChange: (mode: "immersive" | "top-down") => void;
}) {
  return (
    <div className="mb-3 flex justify-center">
      <div className="join" role="group" aria-label="Sky map view">
        <button
          type="button"
          aria-pressed={viewMode === "immersive"}
          onClick={() => onChange("immersive")}
          className={`btn btn-sm join-item ${viewMode === "immersive" ? "btn-primary" : "btn-ghost"}`}
        >
          <Compass className="h-3.5 w-3.5" />
          Point at sky
        </button>
        <button
          type="button"
          aria-pressed={viewMode === "top-down"}
          onClick={() => onChange("top-down")}
          className={`btn btn-sm join-item ${viewMode === "top-down" ? "btn-primary" : "btn-ghost"}`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          Top-down
        </button>
      </div>
    </div>
  );
}

function SkyLegend() {
  return (
    <div className="text-base-content/60 mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:flex sm:flex-wrap sm:justify-center">
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="bg-sky-star h-1.5 w-1.5 rounded-full" />
        Stars: size = brightness
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="bg-sky-star/40 h-1.5 w-1.5 rounded-full" />
        Below horizon: dimmed
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="bg-sky-constellation h-px w-4" />
        Constellation
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="border-sky-dso inline-block h-1.5 w-1.5 rotate-45 border" />
        Deep-sky object
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="bg-sky-planet h-2 w-2 rounded-full" />
        Planet
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="text-sky-radiant font-mono text-xs">✶</span>
        Meteor radiant
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <span className="border-sky-ecliptic h-px w-4 border-t border-dashed" />
        Ecliptic
      </span>
    </div>
  );
}

function SkyMapHelp() {
  return (
    <div className="col-span-12">
      <div className="collapse-arrow border-base-content/10 bg-base-200 collapse rounded-box border">
        <input type="checkbox" aria-label="How to read the sky map" />
        <div className="collapse-title text-xs font-medium">
          How to read the sky map
        </div>
        <div className="collapse-content">
          <p className="text-base-content/60 text-xs leading-relaxed">
            Top-down: centre is straight up (zenith), the ring is the visible
            horizon (dipped for this location&apos;s elevation), and the faint
            band outside is below it. Times use the location&apos;s time zone.
            Drag or use the arrow keys to rotate; hover or tap a dot to
            identify it. Point at sky: raise your phone and the map follows
            where you face.
          </p>
        </div>
      </div>
    </div>
  );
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

  const elevationM = outlet?.elevationM ?? 0;
  const timeZone = outlet?.tz ?? loc.timezone;

  const bodies = useSkyBodies(
    loc.latitude,
    loc.longitude,
    simulatedNow,
    elevationM,
  );

  const { searchIndex, details } = useSkySearchModel({
    stars,
    dso,
    constellations,
    showers,
    bodies,
    latitude: loc.latitude,
    longitude: loc.longitude,
    now: simulatedNow,
    elevationM,
    timezone: timeZone,
    selectedId,
  });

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

  const skyFilter = getSkyFilter(nightMode, dim);
  const catalogStatus = getCatalogStatus(loading, error, loc.name);
  const showCatalog = !loading && !error;
  const stageClass = `sky-fullscreen ${
    fullscreen.fallback
      ? "fixed inset-0 z-[100] flex flex-col bg-base-100"
      : "relative"
  }`;
  const stageStyle = skyFilter ? { filter: skyFilter } : undefined;

  const skyView =
    viewMode === "immersive" ? (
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
        elevationM={elevationM}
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
        elevationM={elevationM}
        now={simulatedNow}
        layers={layers}
        selectedId={selectedId}
        onSelect={handleViewSelect}
        fullscreen={fullscreen.active}
        onToggleFullscreen={() => void fullscreen.toggle()}
      />
    );

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12">
        <div className="card border-base-content/5 bg-base-200 border">
          <div className="card-body gap-0 p-4 sm:p-5">
          <SectionHeader
            icon={Telescope}
            label="Sky map: live sky"
            color="text-primary"
            trailing={
              <span
                key={catalogStatus}
                className="text-base-content/60 w-36 shrink-0 truncate text-right text-xs whitespace-nowrap"
              >
                {catalogStatus}
              </span>
            }
          />
          <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
          <div className="mb-3">
            <SkySearch
              index={searchIndex}
              selectedId={selectedId}
              onSelect={handleSearchSelect}
            />
          </div>
          <SkyControls
            layers={layers}
            onToggleLayer={toggleLayer}
            offsetMinutes={offsetMinutes}
            onOffsetChange={setOffsetMinutes}
            playing={playing}
            onPlayingChange={handlePlayingChange}
            onResetTime={resetTime}
            simulatedNow={simulatedNow}
            timeZone={timeZone}
            nightMode={nightMode}
            onNightModeChange={setNightMode}
            dim={dim}
            onDimChange={setDim}
          />
          <div
            ref={skyViewRef}
            className={stageClass}
            aria-busy={!showCatalog || undefined}
          >
            {showCatalog ? (
              <>
                <div
                  className={fullscreen.active ? "h-full" : undefined}
                  style={stageStyle}
                >
                  {skyView}
                </div>
                {details ? (
                  <div className="pointer-events-none absolute inset-x-2 bottom-16 z-40 flex justify-center sm:inset-x-auto sm:right-3 sm:bottom-16 sm:justify-end">
                    <div className="w-full max-w-sm sm:w-80">
                      <SkyObjectCard
                        details={details}
                        onClose={() => setSelectedId(null)}
                      />
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              // Mirrors the real stage: the planisphere is a max-w-4xl square,
              // the immersive view is 72vh, and both carry one caption line
              // underneath. Same geometry means the card does not grow when the
              // catalog lands (it used to jump the page ~900px).
              <div aria-hidden="true" className="mx-auto w-full max-w-4xl">
                <div
                  className={`skeleton w-full rounded-box ${
                    viewMode === "immersive"
                      ? "h-[min(72vh,720px)] min-h-[420px]"
                      : "aspect-square"
                  }`}
                />
                <div
                  className={`skeleton mt-2 w-full rounded ${
                    viewMode === "immersive"
                      ? "h-[58.5px] md:h-[39px] lg:h-[19.5px]"
                      : "h-12 sm:h-8 md:h-4"
                  }`}
                />
              </div>
            )}
          </div>
          <SkyLegend />
          </div>
        </div>
      </div>

      <SkyMapHelp />
    </div>
  );
}
