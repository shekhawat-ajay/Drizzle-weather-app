// Minimal horizon math for the Sky Map slice.
// Standard formulas (Meeus): JD = epochMillis/86400000 + 2440587.5,
// LST = 280.461 + 360.98564737 * (JD - 2451545.0) + lon, hour angle -> alt/az.
// Catalog positions are J2000; `createHorizonFrame` precesses them once per
// time/location with astronomy-engine's EQJ->EQD matrix and applies the shared
// refraction and horizon-dip policy from `@/utils/atmosphere`.
// Independent re-implementation for the web app; not copied from Sky Map sources.

import {
  MakeTime,
  RotateVector,
  Rotation_EQJ_EQD,
  Vector,
} from "astronomy-engine";
import {
  airDensity,
  apparentAltitudeDeg,
  horizonAltitudeDeg,
} from "@/utils/atmosphere";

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

/**
 * Of-date mean-equator coordinates → geometric horizontal coordinates.
 * Prefer `createHorizonFrame(...).fromJ2000` for catalog positions: it
 * precesses J2000 coordinates to the date and applies the shared apparent
 * altitude (refraction) policy.
 */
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

export interface HorizonFrame {
  /** Altitude of the visible horizon (0 at sea level, negative when elevated). */
  horizonAltDeg: number;
  /** Project J2000 equatorial coordinates (catalog stars, DSOs, figures). */
  fromJ2000(raDeg: number, decDeg: number): AltAz;
  /**
   * Project a precomputed J2000 unit vector (x toward RA 0, y toward RA 6h,
   * z toward the north celestial pole). Catalog renderers cache these vectors
   * so time-play does not recompute trigonometry for every star.
   */
  fromUnitJ2000(x: number, y: number, z: number): AltAz;
  /** Project mean-equator-of-date coordinates (precessed elsewhere). */
  fromOfDate(raDeg: number, decDeg: number): AltAz;
  /** Ecliptic sampled from λ = 0..360° in J2000, precessed to date. */
  ecliptic(stepDeg?: number): AltAz[];
}

/**
 * Precompute the precession matrix, sidereal time, refraction density, and
 * horizon dip for one instant and observer. Both sky views build all catalog
 * points through the returned frame so precession and horizon physics stay
 * consistent across layers.
 */
export function createHorizonFrame(
  date: Date,
  latDeg: number,
  lonDeg: number,
  elevationM = 0,
): HorizonFrame {
  const time = MakeTime(date);
  const rot = Rotation_EQJ_EQD(time).rot;
  const r00 = rot[0]?.[0] ?? 1;
  const r01 = rot[0]?.[1] ?? 0;
  const r02 = rot[0]?.[2] ?? 0;
  const r10 = rot[1]?.[0] ?? 0;
  const r11 = rot[1]?.[1] ?? 1;
  const r12 = rot[1]?.[2] ?? 0;
  const r20 = rot[2]?.[0] ?? 0;
  const r21 = rot[2]?.[1] ?? 0;
  const r22 = rot[2]?.[2] ?? 1;

  const lst = meanSiderealTimeDeg(date, lonDeg);
  const lat = latDeg * DEG2RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const density = airDensity(elevationM);
  const horizonAltDeg = horizonAltitudeDeg(elevationM);

  const projectOfDate = (raDeg: number, decDeg: number): AltAz => {
    const ha = normalizeDegrees(lst - raDeg) * DEG2RAD;
    const dec = decDeg * DEG2RAD;
    const sinDec = Math.sin(dec);
    const cosDec = Math.cos(dec);
    const sinAlt = sinDec * sinLat + cosDec * cosLat * Math.cos(ha);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    const cosAlt = Math.cos(alt);
    let az = 0;
    if (cosAlt > 1e-12) {
      const cosAz = (sinDec - sinAlt * sinLat) / (cosAlt * cosLat);
      const sinAz = (-Math.sin(ha) * cosDec) / cosAlt;
      az = normalizeDegrees(Math.atan2(sinAz, cosAz) * RAD2DEG);
    }
    return {
      alt: apparentAltitudeDeg(alt * RAD2DEG, elevationM, density),
      az,
    };
  };

  const sinLst = Math.sin(lst * DEG2RAD);
  const cosLst = Math.cos(lst * DEG2RAD);

  const fromUnitJ2000 = (x: number, y: number, z: number): AltAz => {
    // astronomy-engine matrices multiply as columns: v' = rot * v.
    const rx = r00 * x + r10 * y + r20 * z;
    const ry = r01 * x + r11 * y + r21 * z;
    const rz = r02 * x + r12 * y + r22 * z;
    // Rotate the of-date equatorial vector into local east/north/up without
    // round-tripping through RA/Dec angles.
    const east = cosLst * ry - sinLst * rx;
    const cosDecCosH = cosLst * rx + sinLst * ry;
    const north = cosLat * rz - sinLat * cosDecCosH;
    const up = sinLat * rz + cosLat * cosDecCosH;
    const alt = Math.asin(Math.max(-1, Math.min(1, up)));
    let az = 0;
    if (Math.hypot(east, north) > 1e-12) {
      az = normalizeDegrees(Math.atan2(east, north) * RAD2DEG);
    }
    return {
      alt: apparentAltitudeDeg(alt * RAD2DEG, elevationM, density),
      az,
    };
  };

  const fromJ2000 = (raDeg: number, decDeg: number): AltAz => {
    const ra = raDeg * DEG2RAD;
    const dec = decDeg * DEG2RAD;
    const cosDec = Math.cos(dec);
    return fromUnitJ2000(
      cosDec * Math.cos(ra),
      cosDec * Math.sin(ra),
      Math.sin(dec),
    );
  };

  const ecliptic = (stepDeg = 2): AltAz[] => {
    const obliquity = 23.4392911 * DEG2RAD;
    const points: AltAz[] = [];
    for (let lambda = 0; lambda < 360; lambda += stepDeg) {
      const l = lambda * DEG2RAD;
      const ra = normalizeDegrees(
        Math.atan2(Math.cos(obliquity) * Math.sin(l), Math.cos(l)) * RAD2DEG,
      );
      const dec = Math.asin(Math.sin(obliquity) * Math.sin(l)) * RAD2DEG;
      points.push(fromJ2000(ra, dec));
    }
    return points;
  };

  return {
    horizonAltDeg,
    fromJ2000,
    fromUnitJ2000,
    fromOfDate: projectOfDate,
    ecliptic,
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
