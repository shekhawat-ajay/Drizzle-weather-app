import { use, useMemo } from "react";
import { useOutletContext } from "react-router";
import { Body, Observer, Equator, Horizon } from "astronomy-engine";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import { getNowAsUTC, parseAsUTC } from "@/utils/formatters";
import { computeStargazingIndex } from "@/utils/astronomy";
import type { StargazingParams } from "@/utils/astronomy";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

export interface HourPoint {
  ts: number;
  time: string;
  sunAlt: number;
  cloudCover: number;
  cloudCoverLow: number;
  cloudCoverMid: number;
  cloudCoverHigh: number;
  isDay: number;
  humidity: number;
  dewPoint: number;
  pressure: number;
  wind: number;
  temperature: number;
  score: number;
  label: string;
}

export interface NightSkyData {
  cards: HourPoint[];
  chartPoints: HourPoint[];
  bestWindow: HourPoint | null;
  currentCloud: number;
  isDaytime: boolean;
  startsAt: Date | null | undefined;
  startsAtIsDusk: boolean;
  tz: string;
  locationName: string;
  latitude: number;
  longitude: number;
}

export interface NightSkyState {
  hasHourly: boolean;
  isLoading: boolean;
  data: NightSkyData | null;
}

function getCurrentCloud(points: HourPoint[], nowMs: number): number {
  let current = points[0]?.cloudCover ?? 0;
  for (const point of points) {
    if (point.ts > nowMs) break;
    current = point.cloudCover;
  }
  return current;
}

function resolveStartsAt(
  astronomyData: AstronomyOutletContext["astronomyData"],
  nowMs: number,
): { startsAt: Date | null | undefined; startsAtIsDusk: boolean } {
  const dusk = astronomyData.sun.astronomicalDusk;
  const sunset = astronomyData.sun.sunset;
  const nextRise = astronomyData.nextRiseSet.nextSunrise;

  const startsAt =
    dusk && dusk.getTime() > nowMs
      ? dusk
      : sunset && sunset.getTime() > nowMs
        ? sunset
        : nextRise;

  return { startsAt, startsAtIsDusk: startsAt != null && startsAt === dusk };
}

export function useNightSkyData(): NightSkyState {
  const { location } = use(LocationContext) as unknown as {
    location: ResultType;
  };
  const { astronomyData, elevationM } =
    useOutletContext<AstronomyOutletContext>();
  const tz = location.timezone ?? "UTC";
  const { data, isLoading } = useHourlyForecast(
    location.latitude,
    location.longitude,
  );
  const hourly = data?.hourly;
  const minutely15 = data?.minutely15;
  const elevM = elevationM ?? 0;
  // API times are wall-clock local pretended as UTC (see formatters.ts).
  // astronomy-engine needs true UTC, so shift back by the zone offset for engine calls only.
  const utcOffsetMs = (data?.utcOffsetSeconds ?? 0) * 1000;

  const moonIllumination = astronomyData.moon.illuminationFraction;
  const sunUpNow = astronomyData.sunPosition.isAboveHorizon;

  const computed = useMemo(() => {
    if (!hourly)
      return {
        chartPoints: [] as HourPoint[],
        cards: [] as HourPoint[],
        bestWindow: null as HourPoint | null,
      };

    const nowMs = getNowAsUTC(tz);
    const endMs = nowMs + 24 * 60 * 60 * 1000;
    const points: HourPoint[] = [];
    const observer = new Observer(location.latitude, location.longitude, elevM);

    // Build visibility/precipProb lookup from minutely_15
    const visMap = new Map<number, number>();
    const precipMap = new Map<number, number>();
    if (minutely15) {
      for (let i = 0; i < minutely15.time.length; i++) {
        const hourMs =
          Math.floor(parseAsUTC(minutely15.time[i]!).getTime() / 3600000) *
          3600000;
        visMap.set(hourMs, minutely15.visibility[i]!);
        precipMap.set(hourMs, minutely15.precipitationProbability[i]!);
      }
    }

    // Per-hour sun/moon altitude (cheap: 24 × 4 calls).
    // ms is pretend-UTC wall-clock - convert to true UTC for the engine.
    const sunMoonAlt = (ms: number): { sunAlt: number; moonAlt: number } => {
      try {
        const d = new Date(ms - utcOffsetMs);
        const sunEqu = Equator(Body.Sun, d, observer, true, true);
        const sunHor = Horizon(d, observer, sunEqu.ra, sunEqu.dec, "normal");
        const moonEqu = Equator(Body.Moon, d, observer, true, true);
        const moonHor = Horizon(d, observer, moonEqu.ra, moonEqu.dec, "normal");
        return { sunAlt: sunHor.altitude, moonAlt: moonHor.altitude };
      } catch {
        return { sunAlt: -90, moonAlt: -90 };
      }
    };

    for (let i = 0; i < hourly.time.length; i++) {
      const ms = parseAsUTC(hourly.time[i]!).getTime();
      if (ms >= nowMs && ms <= endMs) {
        const hourMs = Math.floor(ms / 3600000) * 3600000;
        const { sunAlt, moonAlt } = sunMoonAlt(ms);
        const params: StargazingParams = {
          cloudCover: hourly.cloudCover[i]!,
          cloudCoverLow: hourly.cloudCoverLow[i]!,
          cloudCoverMid: hourly.cloudCoverMid[i]!,
          cloudCoverHigh: hourly.cloudCoverHigh[i]!,
          humidity: hourly.relativeHumidity2M[i]!,
          pressure: hourly.surfacePressure[i]!,
          wind: hourly.windSpeed10M[i]!,
          visibility: visMap.get(hourMs) ?? 20000,
          precipProb: precipMap.get(hourMs) ?? 0,
          temperature: hourly.temperature2M[i]!,
          dewPoint: hourly.dewPoint2M[i]!,
          isDay: sunAlt > 0,
          moonIllumination,
          moonAltitudeDeg: moonAlt,
          sunAltitudeDeg: sunAlt,
        };
        const result = computeStargazingIndex(params);
        points.push({
          ts: ms,
          time: hourly.time[i]!,
          sunAlt,
          cloudCover: hourly.cloudCover[i]!,
          cloudCoverLow: hourly.cloudCoverLow[i]!,
          cloudCoverMid: hourly.cloudCoverMid[i]!,
          cloudCoverHigh: hourly.cloudCoverHigh[i]!,
          isDay: sunAlt > 0 ? 1 : 0,
          humidity: hourly.relativeHumidity2M[i]!,
          dewPoint: hourly.dewPoint2M[i]!,
          pressure: hourly.surfacePressure[i]!,
          wind: hourly.windSpeed10M[i]!,
          temperature: hourly.temperature2M[i]!,
          score: result.score,
          label: result.label,
        });
      }
    }

    // Best viewing window - highest score in true darkness, else any night hour
    const dark = points.filter((p) => p.sunAlt <= -12);
    const night = points.filter((p) => p.sunAlt < 0);
    const pool = dark.length > 0 ? dark : night;
    let bestHour: HourPoint | null = null;
    for (const pt of pool) {
      if (bestHour === null || pt.score > bestHour.score) bestHour = pt;
    }

    return {
      chartPoints: points,
      cards: points,
      bestWindow: bestHour,
    };
  }, [
    hourly,
    minutely15,
    tz,
    moonIllumination,
    location.latitude,
    location.longitude,
    utcOffsetMs,
    elevM,
  ]);

  if (!hourly) return { hasHourly: false, isLoading, data: null };
  if (computed.chartPoints.length === 0)
    return { hasHourly: true, isLoading, data: null };

  const currentCloud = getCurrentCloud(computed.chartPoints, getNowAsUTC(tz));
  const { startsAt, startsAtIsDusk } = resolveStartsAt(
    astronomyData,
    Date.now(),
  );

  return {
    hasHourly: true,
    isLoading,
    data: {
      ...computed,
      currentCloud,
      isDaytime: sunUpNow,
      startsAt,
      startsAtIsDusk,
      tz,
      locationName: location.name,
      latitude: location.latitude,
      longitude: location.longitude,
    },
  };
}
