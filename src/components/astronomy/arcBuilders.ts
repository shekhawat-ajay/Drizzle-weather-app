import type {
  ArcEventMarker,
  ArcStatusLine,
  ArcTransitEvent,
} from "@/components/astronomy/CelestialPositionArc";
import { fmtDurationMs, fmtTime } from "@/utils/formatters";

interface CurvePoint {
  timestamp: number;
  altitude: number;
}

interface HorizonEvent {
  type: string;
  timestamp: Date;
}

interface RiseSetInput {
  curve: CurvePoint[];
  previousEvent: Date | null;
  nextEvent: Date | null;
  isAboveHorizon: boolean;
  nowMs: number;
  timezone?: string | undefined;
  riseTitle: string;
  setTitle: string;
}

/**
 * Build the rise/set markers for a body whose arc comes from an altitude
 * curve. Falls back to points inside the curve when an event is missing.
 */
export function buildRiseSetMarkers({
  curve,
  previousEvent,
  nextEvent,
  isAboveHorizon,
  nowMs,
  timezone,
  riseTitle,
  setTitle,
}: RiseSetInput): { startEvent: ArcEventMarker; endEvent: ArcEventMarker } {
  const firstTs = curve[0]?.timestamp ?? 0;
  const lastTs = curve[curve.length - 1]?.timestamp ?? 0;
  const prevMs = previousEvent?.getTime() ?? firstTs + (lastTs - firstTs) * 0.3;
  const nextMs = nextEvent?.getTime() ?? firstTs + (lastTs - firstTs) * 0.7;

  return {
    startEvent: {
      timeMs: prevMs,
      title: isAboveHorizon ? riseTitle : setTitle,
      mainLabel: fmtTime(new Date(prevMs), timezone),
      subLabel: `${fmtDurationMs(nowMs - prevMs)} ago`,
    },
    endEvent: {
      timeMs: nextMs,
      title: isAboveHorizon ? setTitle : riseTitle,
      mainLabel: fmtTime(new Date(nextMs), timezone),
      subLabel: `in ${fmtDurationMs(nextMs - nowMs)}`,
    },
  };
}

interface EventMarkerInput {
  event: HorizonEvent | null;
  fallbackMs: number;
  nowMs: number;
  timezone?: string | undefined;
  riseTitle: string;
  setTitle: string;
  direction: "past" | "future";
}

/**
 * Build a single marker from an optional horizon event, falling back to the
 * supplied timestamp when the event is unknown.
 */
export function buildEventMarker({
  event,
  fallbackMs,
  nowMs,
  timezone,
  riseTitle,
  setTitle,
  direction,
}: EventMarkerInput): ArcEventMarker {
  const eventMs = event?.timestamp.getTime() ?? fallbackMs;

  return {
    timeMs: eventMs,
    title: event?.type === "RISE" ? riseTitle : setTitle,
    mainLabel: fmtTime(event?.timestamp ?? new Date(eventMs), timezone),
    subLabel: event
      ? direction === "past"
        ? `${fmtDurationMs(nowMs - eventMs)} ago`
        : `in ${fmtDurationMs(eventMs - nowMs)}`
      : undefined,
  };
}

/** Find the highest point of the curve and expose it as a transit marker. */
export function findPeakTransit(
  curve: CurvePoint[],
  title: string,
  timezone?: string | undefined,
): ArcTransitEvent | undefined {
  if (curve.length === 0) return undefined;

  let peakIdx = 0;
  for (let i = 1; i < curve.length; i++) {
    if (curve[i]!.altitude > curve[peakIdx]!.altitude) peakIdx = i;
  }

  const peak = curve[peakIdx]!;
  if (peak.altitude <= 0) return undefined;

  return {
    timeMs: peak.timestamp,
    altitude: peak.altitude,
    title,
    timeLabel: fmtTime(new Date(peak.timestamp), timezone),
  };
}

/** Describe an altitude as an above/below-horizon status line. */
export function horizonStatus(
  altitude: number,
  isAboveHorizon: boolean,
  aboveClass: string,
  belowClass: string,
): ArcStatusLine {
  return isAboveHorizon
    ? {
        text: `${Math.round(altitude)}° above horizon`,
        colorClass: aboveClass,
      }
    : {
        text: `${Math.round(Math.abs(altitude))}° below horizon`,
        colorClass: belowClass,
      };
}
