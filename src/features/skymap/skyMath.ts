// Minimal horizon math for the Sky Map slice.
// Standard formulas (Meeus): JD = epochMillis/86400000 + 2440587.5,
// LST = 280.461 + 360.98564737 * (JD - 2451545.0) + lon, hour angle -> alt/az.
// Independent re-implementation for the web app; not copied from Sky Map sources.

import {
  MakeTime,
  RotateVector,
  Rotation_EQJ_EQD,
  Vector,
} from "astronomy-engine";

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

export function normalizeDegrees(d: number): number {
  const n = d % 360;
  return n < 0 ? n + 360 : n;
}

export function meanSiderealTimeDeg(date: Date, lonDeg: number): number {
  const delta = julianDay(date) - 2451545.0;
  return normalizeDegrees(280.461 + 360.98564737 * delta + lonDeg);
}

export interface AltAz {
  alt: number;
  az: number;
}

export function raDecToAltAz(
  raDeg: number,
  decDeg: number,
  date: Date,
  latDeg: number,
  lonDeg: number,
): AltAz {
  const lst = meanSiderealTimeDeg(date, lonDeg);
  const haDeg = normalizeDegrees(lst - raDeg);
  const ha = haDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;
  const sinAlt =
    Math.sin(dec) * Math.sin(lat) +
    Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAz =
    (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) /
    (Math.cos(alt) * Math.cos(lat));
  const sinAz = (-Math.sin(ha) * Math.cos(dec)) / Math.cos(alt);
  let az = Math.atan2(sinAz, cosAz) * RAD2DEG;
  az = normalizeDegrees(az);
  return { alt: alt * RAD2DEG, az };
}

export interface RaDec {
  ra: number;
  dec: number;
}

/**
 * Precess J2000 equatorial coordinates to the equator of `date` by rotating
 * the unit vector with astronomy-engine's EQJ→EQD matrix. Mirrors the
 * `Rotation_EQJ_EQD` path used for solar-system bodies elsewhere in the app.
 */
export function precessRaDec(raDeg: number, decDeg: number, date: Date): RaDec {
  const time = MakeTime(date);
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const vector = new Vector(
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
    time,
  );
  const rotated = RotateVector(Rotation_EQJ_EQD(time), vector);
  const radius = Math.hypot(rotated.x, rotated.y);
  return {
    ra: normalizeDegrees(Math.atan2(rotated.y, rotated.x) * RAD2DEG),
    dec: Math.atan2(rotated.z, radius) * RAD2DEG,
  };
}

/** Great-circle angle between two equatorial positions, in degrees. */
export function angularSeparationDeg(
  ra1: number,
  dec1: number,
  ra2: number,
  dec2: number,
): number {
  const a1 = ra1 * DEG2RAD;
  const d1 = dec1 * DEG2RAD;
  const a2 = ra2 * DEG2RAD;
  const d2 = dec2 * DEG2RAD;
  const cosine =
    Math.sin(d1) * Math.sin(d2) +
    Math.cos(d1) * Math.cos(d2) * Math.cos(a1 - a2);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * RAD2DEG;
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

/** Right ascension in degrees → "05h 16m". */
export function formatRa(raDeg: number): string {
  const hours = normalizeDegrees(raDeg) / 15;
  let h = Math.floor(hours);
  let m = Math.round((hours - h) * 60);
  if (m === 60) {
    m = 0;
    h = (h + 1) % 24;
  }
  return `${pad2(h)}h ${pad2(m)}m`;
}

/** Declination in degrees → "+46° 00′". */
export function formatDec(decDeg: number): string {
  const sign = decDeg < 0 ? "-" : "+";
  const abs = Math.abs(decDeg);
  let d = Math.floor(abs);
  let m = Math.round((abs - d) * 60);
  if (m === 60) {
    m = 0;
    d += 1;
  }
  return `${sign}${pad2(d)}° ${pad2(m)}′`;
}

const SIDEREAL_DEG_PER_DAY = 360.98564737;
const MS_PER_DAY = 86_400_000;
const DEFAULT_HORIZON_ALT_DEG = -0.5667;

export interface RiseSetResult {
  rise: Date | null;
  set: Date | null;
  circumpolar: boolean;
  neverRises: boolean;
}

function nextTimeForLst(
  targetLstDeg: number,
  date: Date,
  lonDeg: number,
): Date {
  const nowLst = meanSiderealTimeDeg(date, lonDeg);
  const delta = normalizeDegrees(targetLstDeg - nowLst);
  return new Date(date.getTime() + (delta / SIDEREAL_DEG_PER_DAY) * MS_PER_DAY);
}

/**
 * Next rise and set of a fixed J2000 position for an observer.
 *
 * Uses the standard hour-angle solution with a small refraction allowance.
 * Returns `circumpolar` when the object never sets and `neverRises` when it
 * never clears the horizon — the two cases where no event exists.
 */
export function riseSetForRaDec(
  raJ2000: number,
  decJ2000: number,
  date: Date,
  latDeg: number,
  lonDeg: number,
  horizonAltDeg = DEFAULT_HORIZON_ALT_DEG,
): RiseSetResult {
  const { ra, dec } = precessRaDec(raJ2000, decJ2000, date);
  const lat = latDeg * DEG2RAD;
  const del = dec * DEG2RAD;
  const horizon = horizonAltDeg * DEG2RAD;
  const denominator = Math.cos(lat) * Math.cos(del);

  if (Math.abs(denominator) < 1e-9) {
    // Observer at a pole: the altitude is essentially constant.
    const alwaysUp = Math.sin(del) * Math.sin(lat) > Math.sin(horizon);
    return {
      rise: null,
      set: null,
      circumpolar: alwaysUp,
      neverRises: !alwaysUp,
    };
  }

  const cosH =
    (Math.sin(horizon) - Math.sin(lat) * Math.sin(del)) / denominator;
  if (cosH < -1) {
    return { rise: null, set: null, circumpolar: true, neverRises: false };
  }
  if (cosH > 1) {
    return { rise: null, set: null, circumpolar: false, neverRises: true };
  }

  const hourAngle = Math.acos(cosH) * RAD2DEG;
  return {
    rise: nextTimeForLst(ra - hourAngle, date, lonDeg),
    set: nextTimeForLst(ra + hourAngle, date, lonDeg),
    circumpolar: false,
    neverRises: false,
  };
}
