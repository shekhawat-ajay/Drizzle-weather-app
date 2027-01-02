// Solar-system moon positions from JPL SSD mean orbital elements.
//
// The JPL table gives mean elements relative to a reference plane whose pole
// is listed as R.A./Dec. (J2000). We solve the elliptic Kepler equation and
// place the satellite relative to its parent planet's geocentric J2000 vector.
// This is a lightweight mean-element approximation (documented in DECISIONS.md
// D11), accurate enough to put every catalogued moon next to its planet and
// resolve which side of it is visible; it is not a precision ephemeris.

import { Body, GeoVector, MakeTime } from "astronomy-engine";
import { createHorizonFrame, julianDay, normalizeDegrees } from "./skyMath";
import type { SkyMoonElements, SkyObjectRegistry } from "./types";

export interface SkyMoonPosition {
  id: string;
  name: string;
  parent: string;
  ra: number;
  dec: number;
  alt: number;
  az: number;
  separationDeg: number;
  angularDiameterDeg: number;
  phaseFraction: number;
  phaseAngle: number;
}

const AU_KM = 149_597_870.7;
const DEG = Math.PI / 180;

const PARENT_BODY: Record<string, Body> = {
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
};

// Mean radii in km (NASA planetary satellite fact sheets).
const MOON_RADIUS_KM: Record<string, number> = {
  phobos: 11.267,
  deimos: 6.2,
  io: 1821.6,
  europa: 1560.8,
  ganymede: 2634.1,
  callisto: 2410.3,
  titan: 2574.7,
  rhea: 763.8,
  tethys: 531.1,
  dione: 561.4,
  iapetus: 734.5,
  ariel: 578.9,
  umbriel: 584.7,
  titania: 788.9,
  oberon: 761.4,
  triton: 1353.4,
};

type Vec = [number, number, number];

function cross(a: Vec, b: Vec): Vec {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec): Vec {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (length < 1e-12) return [1, 0, 0];
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** Solve Kepler's equation M = E - e sin E for the eccentric anomaly. */
function eccentricAnomaly(meanAnomalyRad: number, e: number): number {
  let E = meanAnomalyRad;
  for (let i = 0; i < 6; i += 1) {
    const delta = (E - e * Math.sin(E) - meanAnomalyRad) / (1 - e * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return E;
}

/**
 * Satellite offset from its parent in J2000 equatorial km.
 * The orbital plane is oriented by the reference pole and node/inclination.
 */
export function moonOffsetKm(elements: SkyMoonElements, date: Date): Vec {
  const days = julianDay(date) - elements.epochJd;
  const n = 360 / elements.P;
  const meanAnomalyDeg = elements.m + n * days;
  const M = normalizeDegrees(meanAnomalyDeg) * DEG;
  const E = eccentricAnomaly(M, elements.e);
  const trueAnomaly =
    2 *
    Math.atan2(
      Math.sqrt(1 + elements.e) * Math.sin(E / 2),
      Math.sqrt(1 - elements.e) * Math.cos(E / 2),
    );
  const u = elements.omega * DEG + trueAnomaly;
  const radius = elements.a * (1 - elements.e * Math.cos(E));
  const node = elements.node * DEG;
  const inc = elements.i * DEG;

  // Orbital plane unit basis (node direction and in-plane perpendicular).
  const nodeDir: Vec = [Math.cos(node), Math.sin(node), 0];
  const perpDir: Vec = [-Math.sin(node), Math.cos(node), 0];
  const inPlane = Math.cos(u) * radius;
  const alongPerp = Math.sin(u) * Math.cos(inc) * radius;
  const outOfPlane = Math.sin(u) * Math.sin(inc) * radius;
  const orbital: Vec = [
    nodeDir[0] * inPlane + perpDir[0] * alongPerp,
    nodeDir[1] * inPlane + perpDir[1] * alongPerp,
    nodeDir[2] * inPlane + perpDir[2] * alongPerp + outOfPlane,
  ];

  // Rotate the orbital frame so its z-axis matches the JPL reference pole.
  const poleRa = elements.poleRa * DEG;
  const poleDec = elements.poleDec * DEG;
  const pole: Vec = [
    Math.cos(poleDec) * Math.cos(poleRa),
    Math.cos(poleDec) * Math.sin(poleRa),
    Math.sin(poleDec),
  ];
  // Ascending node of the reference plane on the J2000 equator as the x-axis.
  let basisX = cross([0, 0, 1], pole);
  if (Math.hypot(basisX[0], basisX[1], basisX[2]) < 1e-6) {
    basisX = [1, 0, 0];
  }
  basisX = normalize(basisX);
  const basisY = normalize(cross(pole, basisX));

  return [
    basisX[0] * orbital[0] + basisY[0] * orbital[1] + pole[0] * orbital[2],
    basisX[1] * orbital[0] + basisY[1] * orbital[1] + pole[1] * orbital[2],
    basisX[2] * orbital[0] + basisY[2] * orbital[1] + pole[2] * orbital[2],
  ];
}

function vectorToRaDec(v: Vec): { ra: number; dec: number } {
  const ra = normalizeDegrees(Math.atan2(v[1], v[0]) / DEG);
  const dec = Math.atan2(v[2], Math.hypot(v[0], v[1])) / DEG;
  return { ra, dec };
}

export function computeMoonPositions({
  registry,
  latitude,
  longitude,
  elevationM,
  now,
  parentPhase,
}: {
  registry: SkyObjectRegistry;
  latitude: number;
  longitude: number;
  elevationM: number;
  now: Date;
  parentPhase?: Map<string, { phaseFraction: number; phaseAngle: number }>;
}): SkyMoonPosition[] {
  const frame = createHorizonFrame(now, latitude, longitude, elevationM);
  const time = MakeTime(now);
  const result: SkyMoonPosition[] = [];
  const parentCache = new Map<string, Vec | null>();

  const parentPositionKm = (parentId: string): Vec | null => {
    if (parentCache.has(parentId)) return parentCache.get(parentId) ?? null;
    const parentBody = PARENT_BODY[parentId];
    let km: Vec | null = null;
    if (parentBody) {
      try {
        const vector = GeoVector(parentBody, time, true);
        km = [vector.x * AU_KM, vector.y * AU_KM, vector.z * AU_KM];
      } catch {
        km = null;
      }
    }
    parentCache.set(parentId, km);
    return km;
  };

  for (const [id, entry] of Object.entries(registry.objects)) {
    if (entry.type !== "moon" || id === "planet/moon") continue;
    if (!entry.parent || !entry.elements) continue;
    const parentKm = parentPositionKm(entry.parent);
    if (!parentKm) continue;
    const offset = moonOffsetKm(entry.elements, now);
    const moonKm: Vec = [
      parentKm[0] + offset[0],
      parentKm[1] + offset[1],
      parentKm[2] + offset[2],
    ];
    const parentLength = Math.hypot(parentKm[0], parentKm[1], parentKm[2]);
    const moonLength = Math.hypot(moonKm[0], moonKm[1], moonKm[2]);
    if (parentLength < 1e-6 || moonLength < 1e-6) continue;

    const separationDeg =
      Math.acos(
        Math.max(-1, Math.min(1, dot(parentKm, moonKm) / (parentLength * moonLength))),
      ) / DEG;
    const { ra, dec } = vectorToRaDec(moonKm);
    const { alt, az } = frame.fromJ2000(ra, dec);
    const slug = id.split("/").pop() ?? id;
    const radiusKm = MOON_RADIUS_KM[slug] ?? 100;
    const angularDiameterDeg =
      (2 * Math.atan(radiusKm / moonLength)) / DEG;
    const phase = parentPhase?.get(entry.parent);
    result.push({
      id,
      name: entry.name,
      parent: entry.parent,
      ra,
      dec,
      alt,
      az,
      separationDeg,
      angularDiameterDeg,
      phaseFraction: phase?.phaseFraction ?? 1,
      phaseAngle: phase?.phaseAngle ?? 0,
    });
  }

  return result.sort((a, b) => a.name.localeCompare(b.name));
}
