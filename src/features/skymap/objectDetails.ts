import { Body, DefineStar, Observer } from "astronomy-engine";
import { constellationName, dsoTypeLabel, formatMonthDay, starLabel, titleCase } from "./display";
import { compassPoint } from "./immersive/geometry";
import type { SearchEntry, SkyObjectKind } from "./search";
import {
  horizonAltitudeDeg,
  searchApparentRiseSet,
} from "@/utils/atmosphere";
import {
  createHorizonFrame,
  formatDec,
  formatRa,
  normalizeDegrees,
} from "./skyMath";
import { formatEventTime } from "./skyTime";
import type { SkyConstellation, SkyDso, SkyStar } from "./types";

export { formatEventTime } from "./skyTime";

export interface SkyPlanetPosition {
  name: string;
  alt: number;
  az: number;
  angularDiameterDeg?: number;
  phaseFraction?: number;
  phaseAngle?: number;
}

export interface SkyObjectContext {
  stars: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  planets: SkyPlanetPosition[];
  sun: { alt: number; az: number; angularDiameterDeg?: number } | null;
  moon: {
    alt: number;
    az: number;
    angularDiameterDeg?: number;
    phaseFraction?: number;
    phaseAngle?: number;
  } | null;
  latitude: number;
  longitude: number;
  now: Date;
  /** Observer elevation above sea level in metres; lowers the visible horizon. */
  elevationM?: number | undefined;
  /** IANA time zone of the selected location. */
  timezone?: string | undefined;
}

export interface SkyObjectRow {
  label: string;
  value: string;
}

export interface SkyObjectDetails {
  id: string;
  kind: SkyObjectKind;
  name: string;
  subtitle: string;
  description: string;
  ra: number | null;
  dec: number | null;
  mag: number | null;
  alt: number | null;
  az: number | null;
  aboveHorizon: boolean;
  rows: SkyObjectRow[];
  riseAt: Date | null;
  setAt: Date | null;
  riseLabel: string;
  setLabel: string;
  circumpolar: boolean;
  neverRises: boolean;
}

const SOLAR_BODY: Record<string, Body> = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
};

const RISE = 1;
const SET = -1;
const SEARCH_DAYS = 2;

function observerFor(context: SkyObjectContext): Observer {
  return new Observer(context.latitude, context.longitude, context.elevationM ?? 0);
}

function searchEvent(
  body: Body,
  direction: number,
  context: SkyObjectContext,
): Date | null {
  try {
    const event = searchApparentRiseSet(
      body,
      observerFor(context),
      direction,
      context.now,
      SEARCH_DAYS,
    );
    return event ? event.date : null;
  } catch {
    return null;
  }
}

function formatAngularSize(diameterDeg: number): string {
  if (diameterDeg >= 1) return `${diameterDeg.toFixed(1)}°`;
  if (diameterDeg >= 1 / 60) {
    return `${Math.round(diameterDeg * 60)}′`;
  }
  return `${Math.round(diameterDeg * 3600)}″`;
}

function magnitudePhrase(mag: number | null): string {
  if (mag == null) return "faint";
  if (mag <= 0) return "very bright";
  if (mag <= 1.5) return "bright";
  if (mag <= 3) return "moderately bright";
  if (mag <= 5) return "faint";
  return "very faint";
}

function horizonPhrase(
  alt: number | null,
  az: number | null,
  horizonAltDeg = 0,
): string {
  if (alt == null || az == null) return "in the current sky";
  if (alt >= horizonAltDeg) {
    return `${Math.round(alt - horizonAltDeg)}° above the ${compassPoint(az)} horizon`;
  }
  return `${Math.round(horizonAltDeg - alt)}° below the ${compassPoint(az)} horizon`;
}

function aliasesFor(
  entry: SearchEntry,
  star: SkyStar | undefined,
  dso: SkyDso | undefined,
): string[] {
  const values = [
    ...(star?.designations ?? []),
    ...(star?.names ?? []),
    ...(dso?.designations ?? []),
    ...(dso?.names ?? []),
  ];
  const seen = new Set<string>([entry.primary.toLowerCase()]);
  const result: string[] = [];
  for (const value of values) {
    const clean = value.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length === 3) break;
  }
  return result;
}

function descriptionFor(
  entry: SearchEntry,
  subtitle: string,
  alt: number | null,
  az: number | null,
  mag: number | null,
  sizeArcmin: number | null,
  name: string,
  horizonAltDeg = 0,
): string {
  if (entry.id.startsWith("planet/")) {
    return `${name} is ${horizonPhrase(alt, az, horizonAltDeg)}.`;
  }
  if (entry.kind === "star") {
    return `A ${magnitudePhrase(mag)} star${
      mag != null ? `, magnitude ${mag.toFixed(1)}` : ""
    }.`;
  }
  if (entry.kind === "dso") {
    const size = sizeArcmin ? `, ~${sizeArcmin}′ across` : "";
    const brightness = mag != null ? `, magnitude ${mag.toFixed(1)}` : "";
    return `${subtitle}${size}${brightness}.`;
  }
  if (entry.kind === "constellation") {
    return `${name} constellation. Centre is ${horizonPhrase(alt, az, horizonAltDeg)}.`;
  }
  if (entry.kind === "shower") {
    const peak = entry.activity?.peak
      ? ` Peaks around ${formatMonthDay(entry.activity.peak)}`
      : "";
    const zhr =
      entry.activity?.peakZhr != null
        ? `, ZHR near ${entry.activity.peakZhr}/h`
        : "";
    return `${name} radiant is ${horizonPhrase(alt, az, horizonAltDeg)}.${peak}${zhr}.`;
  }
  return `${subtitle} in the current sky.`;
}

/**
 * Resolve a search hit into everything an info card needs: display name,
 * generated description, coordinate rows, and the next rise/set. Fixed
 * objects use astronomy-engine's user-defined star so rise/set uses the same
 * model as the planets.
 */
export function resolveSkyObject(
  entry: SearchEntry,
  context: SkyObjectContext,
): SkyObjectDetails {
  const star = context.stars.find((item) => item.id === entry.id);
  const dso = context.dso.find((item) => item.id === entry.id);
  const constellation = context.constellations.find(
    (item) => item.id === entry.id,
  );
  const tail = entry.id.split("/").pop() ?? "";
  const body = entry.id.startsWith("planet/") ? SOLAR_BODY[tail] : undefined;
  const isSun = entry.id === "planet/sun";
  const isMoon = entry.id === "planet/moon";

  let alt: number | null = null;
  let az: number | null = null;
  let angularDiameterDeg: number | null = null;
  if (isSun && context.sun) {
    alt = context.sun.alt;
    az = context.sun.az;
    angularDiameterDeg = context.sun.angularDiameterDeg ?? null;
  } else if (isMoon && context.moon) {
    alt = context.moon.alt;
    az = context.moon.az;
    angularDiameterDeg = context.moon.angularDiameterDeg ?? null;
  } else if (entry.kind === "planet") {
    const planet = context.planets.find(
      (item) => item.name.toLowerCase() === tail,
    );
    if (planet) {
      alt = planet.alt;
      az = planet.az;
      angularDiameterDeg = planet.angularDiameterDeg ?? null;
    }
  }

  const ra =
    star?.ra ??
    dso?.ra ??
    constellation?.ra ??
    (entry.kind !== "planet" ? entry.ra : null);
  const dec =
    star?.dec ??
    dso?.dec ??
    constellation?.dec ??
    (entry.kind !== "planet" ? entry.dec : null);
  const mag = star?.mag ?? dso?.mag ?? entry.mag ?? null;
  const sizeArcmin = dso?.sizeArcmin ?? null;

  const elevationM = context.elevationM ?? 0;
  const horizonAltDeg = horizonAltitudeDeg(elevationM);
  if (alt == null && ra != null && dec != null) {
    const position = createHorizonFrame(
      context.now,
      context.latitude,
      context.longitude,
      elevationM,
    ).fromJ2000(ra, dec);
    alt = position.alt;
    az = position.az;
  }

  const subtitle =
    entry.kind === "star"
      ? "Star"
      : entry.kind === "dso"
        ? dso
          ? dsoTypeLabel(dso.type)
          : "Deep-sky object"
        : entry.kind === "constellation"
          ? "Constellation"
          : entry.kind === "shower"
            ? "Meteor shower"
            : isSun
              ? "Sun"
              : isMoon
                ? "Moon"
                : "Planet";

  const name =
    entry.kind === "star" && star
      ? starLabel(star.name, star.id)
      : entry.kind === "dso" && dso?.name
        ? titleCase(dso.name)
        : entry.kind === "constellation" && constellation
          ? constellationName(constellation.id, constellation.name)
          : entry.primary;

  let riseAt: Date | null = null;
  let setAt: Date | null = null;
  if (body) {
    riseAt = searchEvent(body, RISE, context);
    setAt = searchEvent(body, SET, context);
  } else if (ra != null && dec != null) {
    try {
      DefineStar(Body.Star1, normalizeDegrees(ra) / 15, dec, 1000);
      riseAt = searchEvent(Body.Star1, RISE, context);
      setAt = searchEvent(Body.Star1, SET, context);
    } catch {
      riseAt = null;
      setAt = null;
    }
  }

  const aboveHorizon = alt != null && alt > horizonAltDeg;
  const circumpolar = riseAt == null && setAt == null && aboveHorizon;
  const neverRises = riseAt == null && setAt == null && !aboveHorizon;

  const rows: SkyObjectRow[] = [];
  if (mag != null) rows.push({ label: "Magnitude", value: mag.toFixed(1) });
  if (ra != null) rows.push({ label: "RA", value: formatRa(ra) });
  if (dec != null) rows.push({ label: "Dec", value: formatDec(dec) });
  if (alt != null) {
    rows.push({ label: "Altitude", value: `${Math.round(alt)}°` });
  }
  if (az != null) {
    rows.push({
      label: "Azimuth",
      value: `${Math.round(az)}° ${compassPoint(az)}`,
    });
  }
  if (sizeArcmin != null) {
    rows.push({ label: "Size", value: `${sizeArcmin}′` });
  }
  if (angularDiameterDeg != null && angularDiameterDeg > 0) {
    rows.push({
      label: "Angular size",
      value: formatAngularSize(angularDiameterDeg),
    });
  }
  const planetPosition =
    entry.kind === "planet"
      ? context.planets.find((item) => item.name.toLowerCase() === tail)
      : undefined;
  const phaseFraction = isMoon
    ? context.moon?.phaseFraction
    : planetPosition?.phaseFraction;
  if (phaseFraction != null) {
    rows.push({
      label: "Illumination",
      value: `${Math.round(phaseFraction * 100)}%`,
    });
  }
  if (entry.kind === "shower") {
    const activity = entry.activity;
    if (activity?.peak) {
      rows.push({ label: "Peak", value: formatMonthDay(activity.peak) });
    }
    if (activity?.from && activity?.to) {
      rows.push({
        label: "Active",
        value: `${formatMonthDay(activity.from)} – ${formatMonthDay(
          activity.to,
        )}`,
      });
    }
    if (activity?.peakZhr != null) {
      rows.push({ label: "Peak ZHR", value: `${activity.peakZhr}/h` });
    }
  }
  const aliases = aliasesFor(entry, star, dso);
  if (aliases.length > 0) {
    rows.push({ label: "Also", value: aliases.join(" · ") });
  }

  return {
    id: entry.id,
    kind: entry.kind,
    name,
    subtitle,
    description: descriptionFor(
      entry,
      subtitle,
      alt,
      az,
      mag,
      sizeArcmin,
      name,
      horizonAltDeg,
    ),
    ra,
    dec,
    mag,
    alt,
    az,
    aboveHorizon,
    rows,
    riseAt,
    setAt,
    riseLabel: circumpolar
      ? "Circumpolar"
      : neverRises
        ? "Never rises"
        : riseAt
          ? formatEventTime(riseAt, context.now, context.timezone)
          : "--",
    setLabel: circumpolar
      ? "Never sets"
      : neverRises
        ? "--"
        : setAt
          ? formatEventTime(setAt, context.now, context.timezone)
          : "--",
    circumpolar,
    neverRises,
  };
}
