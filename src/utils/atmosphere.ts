// Shared horizon physics for the sky map and astronomy helpers.
//
// One policy for every object:
//   - apparent altitude = geometric altitude + refraction;
//   - refraction uses astronomy-engine's Meeus-based "normal" model scaled by
//     atmospheric density at the observer's elevation;
//   - the visible horizon dips below horizontal for elevated observers, using
//     the same refracted-horizon model as astronomy-engine's SearchRiseSet
//     (HorizonDipAngle);
//   - rise/set searches invert the apparent-altitude model and call
//     SearchAltitude, so the map, cards, and almanac pages share one threshold.

import {
  Atmosphere,
  Body,
  Refraction,
  SearchAltitude,
  type Observer,
} from "astronomy-engine";

const EARTH_RADIUS_M = 6_371_000;
const HORIZON_REFRACTION_K = 0.175;
const MIN_ELEVATION_M = -500;
const MAX_ELEVATION_M = 100_000;
const RAD2DEG = 180 / Math.PI;

/** Mean apparent semi-diameter of the Sun at 1 AU, in degrees. */
export const SUN_ANGULAR_RADIUS_DEG = 0.2666;
/** Mean apparent semi-diameter of the Moon, in degrees. */
export const MOON_ANGULAR_RADIUS_DEG = 0.2593;

function clampElevation(elevationM: number): number {
  if (!Number.isFinite(elevationM)) return 0;
  return Math.max(MIN_ELEVATION_M, Math.min(MAX_ELEVATION_M, elevationM));
}

/** Relative atmospheric density (1 = sea level) at an observer elevation. */
export function airDensity(elevationM: number): number {
  if (!Number.isFinite(elevationM) || elevationM === 0) return 1;
  return Atmosphere(clampElevation(elevationM)).density;
}

/**
 * Degrees the visible horizon dips below the horizontal for an elevated
 * observer above sea-level ground. Returns 0 at or below sea level.
 */
export function horizonDipDeg(elevationM: number): number {
  if (!Number.isFinite(elevationM) || elevationM <= 0) return 0;
  const height = clampElevation(elevationM);
  // HorizonDipAngle uses temperature at the midpoint of the ray: for an
  // observer standing on ground at the same elevation, that is height / 3.
  const k =
    HORIZON_REFRACTION_K *
    Math.pow(1 - (6.5e-3 / 283.15) * (height / 3), 3.256);
  return (
    RAD2DEG *
    (Math.sqrt((2 * (1 - k) * height) / EARTH_RADIUS_M) / (1 - k))
  );
}

/** Refraction lift in degrees for a geometric altitude. */
export function refractionLiftDeg(
  geometricAltDeg: number,
  elevationM = 0,
  density = airDensity(elevationM),
): number {
  if (!Number.isFinite(geometricAltDeg)) return 0;
  const alt = Math.max(-90, Math.min(90, geometricAltDeg));
  return Math.max(0, Refraction("normal", alt) * density);
}

/** Apparent altitude: geometric altitude plus atmospheric refraction. */
export function apparentAltitudeDeg(
  geometricAltDeg: number,
  elevationM = 0,
  density = airDensity(elevationM),
): number {
  return Math.min(
    90,
    geometricAltDeg + refractionLiftDeg(geometricAltDeg, elevationM, density),
  );
}

/** Altitude of the visible horizon (0 at sea level, negative when elevated). */
export function horizonAltitudeDeg(elevationM = 0): number {
  const dip = horizonDipDeg(elevationM);
  return dip === 0 ? 0 : -dip;
}

/**
 * Invert `apparentAltitudeDeg` to find the geometric altitude that appears at
 * `apparentAltDeg`. Monotonic over [-90, 90]; bisection is cheap and robust.
 */
export function geometricAltitudeForApparent(
  apparentAltDeg: number,
  elevationM = 0,
): number {
  const target = Math.max(-90, Math.min(90, apparentAltDeg));
  const density = airDensity(elevationM);
  let lo = -90;
  let hi = 90;
  for (let i = 0; i < 32; i += 1) {
    const mid = (lo + hi) / 2;
    if (apparentAltitudeDeg(mid, elevationM, density) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Apparent semi-diameter used for rise/set (upper limb crossing). */
export function bodyAngularRadiusDeg(body: Body): number {
  if (body === Body.Sun) return SUN_ANGULAR_RADIUS_DEG;
  if (body === Body.Moon) return MOON_ANGULAR_RADIUS_DEG;
  return 0;
}

/**
 * Rise/set of a body's upper limb through the visible horizon under the shared
 * apparent-altitude policy. Equivalent in shape to astronomy-engine's
 * SearchRiseSet, but uses our refraction density and elevation dip so map
 * thresholds, info cards, and rise/set all agree.
 */
export function searchApparentRiseSet(
  body: Body,
  observer: Observer,
  direction: number,
  dateStart: Date,
  limitDays: number,
  angularRadiusDeg = bodyAngularRadiusDeg(body),
): ReturnType<typeof SearchAltitude> {
  const elevationM = observer.height;
  const horizonAlt = horizonAltitudeDeg(elevationM);
  const targetApparent = horizonAlt - angularRadiusDeg;
  const targetGeometric = geometricAltitudeForApparent(
    targetApparent,
    elevationM,
  );
  return SearchAltitude(
    body,
    observer,
    direction,
    dateStart,
    limitDays,
    targetGeometric,
  );
}
