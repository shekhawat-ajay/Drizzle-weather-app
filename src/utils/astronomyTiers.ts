/**
 * The astronomy engine's two compute tiers, extracted so the same work can run
 * inside a worker (default) or on the main thread (environments without Worker).
 *
 * Both functions are pure: same params in, same data out, no React, no globals.
 */

import {
  calcMoonData,
  calcMoonPosition,
  calcNextRiseSet,
  calcNextSeason,
  calcPlanetData,
  calcSunData,
  calcSunPosition,
  calcUpcomingEclipses,
  getFullMoonCycle,
  getNextDistanceExtremes,
  getNextLunarEclipse,
  getNextSupermoon,
} from "@/utils/astronomy";
import type { AstronomyPositions, AstronomyStatic } from "@/types/astronomy";

export interface AstronomyTierParams {
  latitude: number;
  longitude: number;
  elevationM: number;
  /** Local midnight for the location, in UTC. */
  todayStart: Date;
  /** The instant the tier is computed for. */
  now: Date;
}

/** Once per location: sun/moon day data plus the year-scan lookups. */
export function computeStaticTier({
  latitude,
  longitude,
  elevationM,
  todayStart,
  now,
}: AstronomyTierParams): AstronomyStatic {
  return {
    sun: calcSunData(latitude, longitude, todayStart, elevationM),
    moon: calcMoonData(latitude, longitude, todayStart, elevationM),
    distanceExtremes: getNextDistanceExtremes(todayStart),
    lunarEclipseInfo: getNextLunarEclipse(todayStart),
    supermoonInfo: getNextSupermoon(todayStart),
    nextSeason: calcNextSeason(now),
    upcomingEclipses: calcUpcomingEclipses(latitude, longitude, now, elevationM),
  };
}

/** Refreshed every few minutes: where things are in the sky right now. */
export function computePositionsTier({
  latitude,
  longitude,
  elevationM,
  todayStart,
  now,
}: AstronomyTierParams): AstronomyPositions {
  return {
    sunPosition: calcSunPosition(latitude, longitude, now, elevationM),
    moonPosition: calcMoonPosition(latitude, longitude, now, elevationM),
    planets: calcPlanetData(latitude, longitude, todayStart, now, elevationM),
    nextRiseSet: calcNextRiseSet(latitude, longitude, now, elevationM),
    fullMoonCycle: getFullMoonCycle(now),
  };
}
