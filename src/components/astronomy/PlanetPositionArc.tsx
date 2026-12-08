import { useMemo } from "react";
import { Body, Observer, Equator, Horizon } from "astronomy-engine";
import CelestialPositionArc from "@/components/astronomy/CelestialPositionArc";
import type {
  CelestialTheme,
  ArcCurrentPosition,
} from "@/components/astronomy/CelestialPositionArc";
import {
  buildEventMarker,
  findPeakTransit,
  horizonStatus,
} from "@/components/astronomy/arcBuilders";
import type { CelestialStatus } from "@/types/celestial";
import type { PlanetData } from "@/types/astronomy";
import { arcTone, skyPalette } from "@/features/skymap/skyPalette";

const PLANET_BODY_MAP: Record<string, Body> = {
  Mercury: Body.Mercury,
  Venus: Body.Venus,
  Mars: Body.Mars,
  Jupiter: Body.Jupiter,
  Saturn: Body.Saturn,
  Uranus: Body.Uranus,
  Neptune: Body.Neptune,
};

const PLANET_THEME: CelestialTheme = {
  ...arcTone("planet"),
  tooltipDot: "bg-primary",
  statusAbove: "text-primary font-semibold",
  statusBelow: "text-base-content/60",
};

function planetIconDataUrl(planet: string): string {
  const letter = planet.charAt(0).toUpperCase();
  const color = encodeURIComponent(skyPalette().dso);
  const stroke = encodeURIComponent(skyPalette().text);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'><circle cx='14' cy='14' r='12' fill='${color}' stroke='${stroke}' stroke-width='1.5'/><text x='14' y='18' text-anchor='middle' font-size='12' font-family='sans-serif' font-weight='700' fill='${stroke}'>${letter}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface PlanetPositionArcProps {
  planetName: string;
  latitude: number;
  longitude: number;
  celestial: CelestialStatus;
  positional: PlanetData;
  timezone?: string;
  elevationM?: number;
}

export default function PlanetPositionArc({
  planetName,
  latitude,
  longitude,
  celestial,
  positional,
  timezone,
  elevationM = 0,
}: PlanetPositionArcProps) {
  const { state, pastEvent, futureEvent } = celestial;

  const nowMs = Date.now();

  const arcData = useMemo(() => {
    const body = PLANET_BODY_MAP[planetName];
    if (!body) return null;

    const observer = new Observer(latitude, longitude, elevationM);
    // Snapshot inside the memo so it isn't a dependency that changes every render
    const now = Date.now();

    // Determine window from past/future events, fallback to 24h around now
    const prevMs = pastEvent?.timestamp.getTime() ?? now - 12 * 3600000;
    const nextMs = futureEvent?.timestamp.getTime() ?? now + 12 * 3600000;

    let windowStartMs = Math.min(prevMs, nextMs);
    let windowEndMs = Math.max(prevMs, nextMs);
    // Ensure window is at least 6h if events are very close or missing
    if (windowEndMs - windowStartMs < 6 * 3600000) {
      windowStartMs = now - 12 * 3600000;
      windowEndMs = now + 12 * 3600000;
    }

    const padMs = 60 * 60 * 1000;
    const sampleStartMs = windowStartMs - padMs;
    const sampleEndMs = windowEndMs + padMs;
    const spanMs = sampleEndMs - sampleStartMs;

    const SAMPLES = 32;
    const curve: { timestamp: number; altitude: number }[] = [];
    let peakAltitude = positional.altitude;
    let minAltitude = positional.altitude;

    for (let i = 0; i <= SAMPLES; i++) {
      const fraction = i / SAMPLES;
      const ms = sampleStartMs + fraction * spanMs;
      const d = new Date(ms);
      const equ = Equator(body, d, observer, true, true);
      const hor = Horizon(d, observer, equ.ra, equ.dec, "normal");
      curve.push({ timestamp: ms, altitude: hor.altitude });
      if (ms >= windowStartMs && ms <= windowEndMs) {
        if (hor.altitude > peakAltitude) peakAltitude = hor.altitude;
        if (hor.altitude < minAltitude) minAltitude = hor.altitude;
      }
    }

    // Ensure bounds considered
    for (const boundMs of [windowStartMs, windowEndMs]) {
      const d = new Date(boundMs);
      const equ = Equator(body, d, observer, true, true);
      const hor = Horizon(d, observer, equ.ra, equ.dec, "normal");
      if (hor.altitude > peakAltitude) peakAltitude = hor.altitude;
      if (hor.altitude < minAltitude) minAltitude = hor.altitude;
    }

    return { curve, peakAltitude, minAltitude, windowStartMs, windowEndMs };
  }, [planetName, latitude, longitude, elevationM, pastEvent, futureEvent, positional.altitude]);

  if (!arcData) return null;

  const { curve, peakAltitude, minAltitude } = arcData;

  const startEvent = buildEventMarker({
    event: pastEvent,
    fallbackMs: arcData.windowStartMs,
    nowMs,
    timezone,
    riseTitle: "Rise",
    setTitle: "Set",
    direction: "past",
  });

  const endEvent = buildEventMarker({
    event: futureEvent,
    fallbackMs: arcData.windowEndMs,
    nowMs,
    timezone,
    riseTitle: "Rise",
    setTitle: "Set",
    direction: "future",
  });

  const transitEvent = findPeakTransit(
    curve,
    `${planetName} Transit`,
    timezone,
  );

  const isAbove = state === "ABOVE";

  const current: ArcCurrentPosition = {
    timeMs: nowMs,
    altitude: positional.altitude,
    azimuth: positional.azimuth,
    isAboveHorizon: isAbove,
    iconUrl: planetIconDataUrl(planetName),
  };

  return (
    <CelestialPositionArc
      title={`${planetName} Position`}
      curveData={curve}
      current={current}
      peakAltitude={peakAltitude}
      minAltitude={minAltitude}
      startEvent={startEvent}
      endEvent={endEvent}
      transitEvent={transitEvent}
      theme={PLANET_THEME}
      status={horizonStatus(
        positional.altitude,
        isAbove,
        PLANET_THEME.statusAbove,
        PLANET_THEME.statusBelow,
      )}
      timezone={timezone}
    />
  );
}
