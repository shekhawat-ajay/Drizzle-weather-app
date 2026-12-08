import CelestialPositionArc from "@/components/astronomy/CelestialPositionArc";
import type {
  CelestialTheme,
  ArcCurrentPosition,
  ArcStatusLine,
} from "@/components/astronomy/CelestialPositionArc";
import type { SunPositionData } from "@/types/astronomy";
import {
  buildRiseSetMarkers,
  findPeakTransit,
  horizonStatus,
} from "@/components/astronomy/arcBuilders";
import { arcTone } from "@/features/skymap/skyPalette";

interface SunPositionArcProps {
  sunPosition: SunPositionData;
  timezone?: string | undefined;
}

/* ── Sun theme tokens ── */

const SUN_THEME: CelestialTheme = {
  ...arcTone("sun"),
  tooltipDot: "bg-accent",
  statusAbove: "text-accent font-semibold",
  statusBelow: "text-base-content/60",
};

function sunStatus(altitude: number, isAboveHorizon: boolean): ArcStatusLine {
  if (isAboveHorizon) {
    return {
      text: `${Math.round(altitude)}° above horizon`,
      colorClass: SUN_THEME.statusAbove,
    };
  }
  if (altitude > -6) {
    return { text: "Twilight", colorClass: "text-primary font-medium" };
  }
  return horizonStatus(
    altitude,
    false,
    SUN_THEME.statusAbove,
    SUN_THEME.statusBelow,
  );
}

export default function SunPositionArc({
  sunPosition,
  timezone,
}: SunPositionArcProps) {
  const {
    altitude,
    azimuth,
    isAboveHorizon,
    altitudeCurve,
    peakAltitude,
    minAltitude,
    previousEvent,
    nextEvent,
  } = sunPosition;

  const nowMs = Date.now();
  const curveData = altitudeCurve ?? [];

  const { startEvent, endEvent } = buildRiseSetMarkers({
    curve: curveData,
    previousEvent,
    nextEvent,
    isAboveHorizon,
    nowMs,
    timezone,
    riseTitle: "Sunrise",
    setTitle: "Sunset",
  });

  const transitEvent = isAboveHorizon
    ? findPeakTransit(curveData, "Solar Noon", timezone)
    : undefined;

  const current: ArcCurrentPosition = {
    timeMs: nowMs,
    altitude,
    azimuth,
    isAboveHorizon,
    iconUrl: "/sun.svg",
  };

  return (
    <CelestialPositionArc
      title="Sun Position"
      curveData={curveData}
      current={current}
      peakAltitude={peakAltitude}
      minAltitude={minAltitude}
      startEvent={startEvent}
      endEvent={endEvent}
      transitEvent={transitEvent}
      theme={SUN_THEME}
      status={sunStatus(altitude, isAboveHorizon)}
      timezone={timezone}
    />
  );
}
