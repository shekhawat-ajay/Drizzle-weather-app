import CelestialPositionArc from "@/components/astronomy/CelestialPositionArc";
import type {
  CelestialTheme,
  ArcCurrentPosition,
} from "@/components/astronomy/CelestialPositionArc";
import type { MoonPositionData } from "@/types/astronomy";
import {
  buildRiseSetMarkers,
  findPeakTransit,
  horizonStatus,
} from "@/components/astronomy/arcBuilders";
import { arcTone } from "@/features/skymap/skyPalette";

interface MoonPositionArcProps {
  moonPosition: MoonPositionData;
  phaseIcon: string;
  timezone?: string | undefined;
}

/* ── Moon theme tokens ── */

const MOON_THEME: CelestialTheme = {
  ...arcTone("moon"),
  tooltipDot: "bg-primary",
  statusAbove: "text-primary font-semibold",
  statusBelow: "text-base-content/60",
};

export default function MoonPositionArc({
  moonPosition,
  phaseIcon,
  timezone,
}: MoonPositionArcProps) {
  const {
    altitude,
    azimuth,
    isAboveHorizon,
    altitudeCurve,
    peakAltitude,
    minAltitude,
    previousEvent,
    nextEvent,
  } = moonPosition;

  const nowMs = Date.now();
  const curveData = altitudeCurve ?? [];

  const { startEvent, endEvent } = buildRiseSetMarkers({
    curve: curveData,
    previousEvent,
    nextEvent,
    isAboveHorizon,
    nowMs,
    timezone,
    riseTitle: "Moonrise",
    setTitle: "Moonset",
  });

  const transitEvent = isAboveHorizon
    ? findPeakTransit(curveData, "Lunar Transit", timezone)
    : undefined;

  const current: ArcCurrentPosition = {
    timeMs: nowMs,
    altitude,
    azimuth,
    isAboveHorizon,
    iconUrl: phaseIcon,
  };

  return (
    <CelestialPositionArc
      title="Moon Position"
      curveData={curveData}
      current={current}
      peakAltitude={peakAltitude}
      minAltitude={minAltitude}
      startEvent={startEvent}
      endEvent={endEvent}
      transitEvent={transitEvent}
      theme={MOON_THEME}
      status={horizonStatus(
        altitude,
        isAboveHorizon,
        MOON_THEME.statusAbove,
        MOON_THEME.statusBelow,
      )}
      timezone={timezone}
    />
  );
}
