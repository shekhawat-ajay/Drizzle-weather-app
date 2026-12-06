import { Body, DefineStar, Observer, SearchRiseSet } from "astronomy-engine";
import { constellationName, dsoTypeLabel, formatMonthDay, starLabel, titleCase } from "./display";
import { compassPoint } from "./immersive/geometry";
import type { SearchEntry, SkyObjectKind } from "./search";
import {
  formatDec,
  formatRa,
  normalizeDegrees,
  raDecToAltAz,
} from "./skyMath";
import type { SkyConstellation, SkyDso, SkyStar } from "./types";

export interface SkyPlanetPosition {
  name: string;
  alt: number;
  az: number;
  phaseFraction?: number;
  phaseAngle?: number;
}

export interface SkyObjectContext {
  stars: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  planets: SkyPlanetPosition[];
  sun: { alt: number; az: number } | null;
  moon: {
    alt: number;
    az: number;
    phaseFraction?: number;
    phaseAngle?: number;
  } | null;
  latitude: number;
  longitude: number;
  now: Date;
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
  return new Observer(context.latitude, context.longitude, 0);
}

function searchEvent(
  body: Body,
  direction: number,
  context: SkyObjectContext,
): Date | null {
  try {
    const event = SearchRiseSet(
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

/** Format a rise/set instant in the viewer's local time zone. */
export function formatEventTime(date: Date, now: Date): string {
  const time = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (date.toDateString() === now.toDateString()) return time;
  const day = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `${day}, ${time}`;
}

function magnitudePhrase(mag: number | null): string {
  if (mag == null) return "faint";
  if (mag <= 0) return "very bright";
  if (mag <= 1.5) return "bright";
  if (mag <= 3) return "moderately bright";
  if (mag <= 5) return "faint";
  return "very faint";
}

function horizonPhrase(alt: number | null, az: number | null): string {
  if (alt == null || az == null) return "in the current sky";
  if (alt > 0) {
    return `${Math.round(alt)}° above the ${compassPoint(az)} horizon`;
  }
  return `${Math.round(Math.abs(alt))}° below the ${compassPoint(az)} horizon`;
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
): string {
  if (entry.id.startsWith("planet/")) {
    return `${name} is currently ${horizonPhrase(alt, az)}.`;
  }
  if (entry.kind === "star") {
    return `A ${magnitudePhrase(mag)} star${
      mag != null ? ` of apparent magnitude ${mag.toFixed(1)}` : ""
    }.`;
  }
  if (entry.kind === "dso") {
    const size = sizeArcmin ? `, about ${sizeArcmin}′ across` : "";
    const brightness = mag != null ? ` and magnitude ${mag.toFixed(1)}` : "";
    return `${subtitle}${size}${brightness}.`;
  }
  if (entry.kind === "constellation") {
    return `The constellation ${name}. Its catalog centre is ${horizonPhrase(
      alt,
      az,
    )}.`;
  }
  if (entry.kind === "shower") {
    const peak = entry.activity?.peak
      ? ` It peaks around ${formatMonthDay(entry.activity.peak)}`
      : "";
    const zhr =
      entry.activity?.peakZhr != null
        ? `, with a peak ZHR near ${entry.activity.peakZhr} meteors per hour`
        : "";
    return `The radiant of the ${name} meteor shower is ${horizonPhrase(
      alt,
      az,
    )}.${peak}${zhr}.`;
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
  if (isSun && context.sun) {
    alt = context.sun.alt;
    az = context.sun.az;
  } else if (isMoon && context.moon) {
    alt = context.moon.alt;
    az = context.moon.az;
  } else if (entry.kind === "planet") {
    const planet = context.planets.find(
      (item) => item.name.toLowerCase() === tail,
    );
    if (planet) {
      alt = planet.alt;
      az = planet.az;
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

  if (alt == null && ra != null && dec != null) {
    const position = raDecToAltAz(
      ra,
      dec,
      context.now,
      context.latitude,
      context.longitude,
    );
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

  const aboveHorizon = alt != null && alt > 0;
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
          ? formatEventTime(riseAt, context.now)
          : "--",
    setLabel: circumpolar
      ? "Never sets"
      : neverRises
        ? "--"
        : setAt
          ? formatEventTime(setAt, context.now)
          : "--",
    circumpolar,
    neverRises,
  };
}
