import type {
  MeteorActivity,
  SkyConstellation,
  SkyDso,
  SkyObjectRegistry,
  SkyStar,
} from "./types";

export type SkyObjectKind =
  | "star"
  | "dso"
  | "constellation"
  | "planet"
  | "dwarf_planet"
  | "moon"
  | "shower"
  | "coordinates";

export interface SearchEntry {
  id: string;
  kind: SkyObjectKind;
  primary: string;
  aliases: string[];
  ra: number | null;
  dec: number | null;
  mag: number | null;
  activity?: MeteorActivity;
  /** Parent planet id for a catalogued moon (`planet/jupiter`). */
  parentId?: string;
}

export interface SearchIndex {
  entries: SearchEntry[];
}

export interface SearchResult {
  entry: SearchEntry;
  score: number;
  matched: string;
}

export interface SearchSource {
  stars: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  objects?: SkyObjectRegistry | null;
}

const KIND_BY_PREFIX: Record<string, SkyObjectKind> = {
  star: "star",
  dso: "dso",
  constellation: "constellation",
  planet: "planet",
  moon: "moon",
  shower: "shower",
};

const GREEK: Record<string, string> = {
  "α": "alpha",
  "β": "beta",
  "γ": "gamma",
  "δ": "delta",
  "ε": "epsilon",
  "ζ": "zeta",
  "η": "eta",
  "θ": "theta",
  "ι": "iota",
  "κ": "kappa",
  "λ": "lambda",
  "μ": "mu",
  "ν": "nu",
  "ξ": "xi",
  "ο": "omicron",
  "π": "pi",
  "ρ": "rho",
  "σ": "sigma",
  "ς": "sigma",
  "τ": "tau",
  "υ": "upsilon",
  "φ": "phi",
  "χ": "chi",
  "ψ": "psi",
  "ω": "omega",
};

/**
 * Fold a display name into a comparable key: lower-case, Greek letters
 * expanded to Latin names, diacritics stripped, punctuation collapsed.
 * "Boötes", "BOOTES" and "bootes" all become "bootes"; "α Cyg" becomes
 * "alpha cyg" so it matches a search for "alpha cygni".
 */
export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[α-ω]/g, (ch) => ` ${GREEK[ch] ?? ""} `)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleFromId(id: string): string {
  const tail = id.split("/").pop() ?? id;
  return tail
    .split(/[_-]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function kindFromId(id: string): SkyObjectKind | null {
  const prefix = id.split("/")[0];
  return prefix ? KIND_BY_PREFIX[prefix] ?? null : null;
}

function hasName(entry: SearchEntry, name: string): boolean {
  const key = normalizeName(name);
  if (!key) return true;
  return (
    normalizeName(entry.primary) === key ||
    entry.aliases.some((alias) => normalizeName(alias) === key)
  );
}

export function buildSearchIndex(source: SearchSource): SearchIndex {
  const entries: SearchEntry[] = [];

  const add = (
    id: string,
    kind: SkyObjectKind,
    primary: string,
    aliases: string[],
    ra: number | null,
    dec: number | null,
    mag: number | null,
    activity?: MeteorActivity,
    parentId?: string,
  ) => {
    const cleanPrimary = primary.trim();
    if (!cleanPrimary) return;
    const entry: SearchEntry = {
      id,
      kind,
      primary: cleanPrimary,
      aliases: [],
      ra,
      dec,
      mag,
    };
    if (activity) entry.activity = activity;
    if (parentId) entry.parentId = parentId;
    for (const alias of aliases) {
      const clean = alias.trim();
      if (clean && !hasName(entry, clean)) entry.aliases.push(clean);
    }
    entries.push(entry);
  };

  for (const star of source.stars) {
    add(
      star.id,
      "star",
      star.name || titleFromId(star.id),
      [...(star.names ?? []), ...(star.designations ?? [])],
      star.ra,
      star.dec,
      star.mag,
    );
  }

  for (const object of source.dso) {
    add(
      object.id,
      "dso",
      object.name || object.desig || titleFromId(object.id),
      [...(object.names ?? []), ...(object.designations ?? [])],
      object.ra,
      object.dec,
      object.mag,
    );
  }

  for (const constellation of source.constellations) {
    add(
      constellation.id,
      "constellation",
      constellation.name || titleFromId(constellation.id),
      [],
      constellation.ra,
      constellation.dec,
      null,
    );
  }

  const registry = source.objects?.objects ?? {};
  for (const [id, object] of Object.entries(registry)) {
    let kind = kindFromId(id);
    if (!kind) continue;
    if (object.type === "dwarf_planet") kind = "dwarf_planet";
    else if (id === "planet/moon") kind = "moon";
    const parentId =
      kind === "moon" && id !== "planet/moon" && object.parent
        ? `planet/${object.parent}`
        : undefined;
    add(
      id,
      kind,
      object.name || titleFromId(id),
      [],
      object.ra ?? null,
      object.dec ?? null,
      null,
      object.activity,
      parentId,
    );
  }

  return { entries };
}

/** Kind label derived from an object id prefix (used by see-also chips). */
export function kindFromObjectId(id: string): SkyObjectKind | null {
  if (id === "planet/moon") return "moon";
  if (id === "planet/pluto") return "dwarf_planet";
  return kindFromId(id);
}

function scoreName(normalized: string, query: string): number {
  if (!normalized) return 0;
  if (normalized === query) return 1000;
  const extra = Math.min(200, normalized.length - query.length);
  if (normalized.startsWith(query)) return 700 - extra;
  if (normalized.includes(` ${query}`)) return 500 - extra;
  if (normalized.includes(query)) return 300 - extra;
  return 0;
}

/**
 * Fallback for typos and skipped letters ("sirus" → "sirius"). Rewards
 * consecutive matches, and only kicks in for queries of three or more
 * characters so it never floods the list with noise.
 */
function fuzzyScore(normalized: string, query: string): number {
  if (query.length < 3 || normalized.length < query.length) return 0;
  let queryIndex = 0;
  let streak = 0;
  let score = 0;
  for (
    let index = 0;
    index < normalized.length && queryIndex < query.length;
    index += 1
  ) {
    if (normalized[index] === query[queryIndex]) {
      queryIndex += 1;
      streak += 1;
      score += 8 + streak * 2;
    } else {
      streak = 0;
    }
  }
  return queryIndex === query.length ? score : 0;
}

function parseSexagesimal(
  text: string,
  hours: boolean,
): number | null {
  const trimmed = text.trim();
  const numbers = trimmed.match(/\d+(?:\.\d+)?/g);
  if (!numbers || numbers.length < 1 || numbers.length > 3) return null;
  const values = numbers.map(Number);
  if (!values.every(Number.isFinite)) return null;
  const first = values[0] ?? 0;
  const second = values[1] ?? 0;
  const third = values[2] ?? 0;
  const sign = trimmed.startsWith("-") ? -1 : 1;
  const magnitude = first + second / 60 + third / 3600;
  const degreeValue = hours ? magnitude * 15 : magnitude;
  return sign * degreeValue;
}

export interface CoordinatePosition {
  ra: number;
  dec: number;
}

function formatCoordinateName(ra: number, dec: number): string {
  const hours = ((ra % 360) + 360) % 360 / 15;
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60) % 60;
  const sign = dec < 0 ? "-" : "+";
  const abs = Math.abs(dec);
  const d = Math.floor(abs);
  const dm = Math.round((abs - d) * 60) % 60;
  return `RA ${String(h % 24).padStart(2, "0")}h ${String(m).padStart(2, "0")}m · Dec ${sign}${String(d).padStart(2, "0")}° ${String(dm).padStart(2, "0")}'`;
}

/**
 * Parse a coordinate query: "5h 35m -5° 23'", "05:35:16 -05:23:22",
 * "83.82, -5.39", or "83.82 -5.39" (decimal degrees).
 */
export function parseCoordinateQuery(query: string): CoordinatePosition | null {
  const text = query.trim();
  if (!text) return null;

  const decimal = /^([+-]?\d+(?:\.\d+)?)\s*[, ]\s*([+-]?\d+(?:\.\d+)?)$/.exec(text);
  if (decimal) {
    const ra = Number(decimal[1]);
    const dec = Number(decimal[2]);
    if (
      Number.isFinite(ra) &&
      Number.isFinite(dec) &&
      ra >= 0 &&
      ra <= 360 &&
      dec >= -90 &&
      dec <= 90
    ) {
      return { ra: ra % 360, dec };
    }
    return null;
  }

  // Split into RA and Dec tokens. The declination starts with a sign, or the
  // RA includes an 'h' separator (e.g. "5h 35m -5° 23'"). Also accept a
  // colon pair like "05:35:16 -05:23:22".
  let raPart: string | null = null;
  let decPart: string | null = null;

  const hMatch = /^(.+?[hH].*?)\s+([+-].+)$/.exec(text);
  if (hMatch) {
    raPart = hMatch[1]!.trim();
    decPart = hMatch[2]!.trim();
  } else {
    const colonMatch = /^(\d{1,2}:\d{2}(?::\d{1,2}(?:\.\d+)?)?)\s+([+-]?\d{1,2}:\d{2}(?::\d{1,2}(?:\.\d+)?)?)$/.exec(
      text,
    );
    if (colonMatch) {
      raPart = `${colonMatch[1]}h`;
      decPart = `${colonMatch[2]}d`;
    } else {
      const tokens = text.split(/\s+/);
      if (tokens.length === 2) {
        raPart = tokens[0]!;
        decPart = tokens[1]!;
      }
    }
  }

  if (!raPart || !decPart) return null;
  if (raPart.includes("h") || raPart.includes("H")) {
    const raDeg = parseSexagesimal(raPart, true);
    const decDeg = parseSexagesimal(decPart, false);
    if (raDeg == null || decDeg == null) return null;
    if (decDeg < -90 || decDeg > 90) return null;
    return { ra: ((raDeg % 360) + 360) % 360, dec: decDeg };
  }
  return null;
}

export function coordinateEntry(position: CoordinatePosition): SearchEntry {
  const primary = formatCoordinateName(position.ra, position.dec);
  return {
    id: `coord/${position.ra.toFixed(4)}/${position.dec.toFixed(4)}`,
    kind: "coordinates",
    primary,
    aliases: [],
    ra: position.ra,
    dec: position.dec,
    mag: null,
  };
}

/** Parse a `coord/...` id back into a coordinate position. */
export function coordinatesFromId(id: string): CoordinatePosition | null {
  const match = /^coord\/([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/.exec(id);
  if (!match) return null;
  const ra = Number(match[1]);
  const dec = Number(match[2]);
  if (!Number.isFinite(ra) || !Number.isFinite(dec)) return null;
  return { ra, dec };
}

/**
 * Prefix-first ranked search over primary names and aliases. Brighter
 * objects win ties, so "sir" returns Sirius before an obscure aid star.
 * Coordinate queries add a synthetic target at the top.
 */
export function searchSky(
  index: SearchIndex,
  query: string,
  limit = 20,
): SearchResult[] {
  const results: SearchResult[] = [];
  const coordinate = parseCoordinateQuery(query);
  if (coordinate) {
    const entry = coordinateEntry(coordinate);
    results.push({ entry, score: 10_000, matched: entry.primary });
  }

  const needle = normalizeName(query);
  if (!needle) return results;

  for (const entry of index.entries) {
    let best = 0;
    let matched = entry.primary;
    for (const candidate of [entry.primary, ...entry.aliases]) {
      const normalized = normalizeName(candidate);
      const score = scoreName(normalized, needle) || fuzzyScore(normalized, needle);
      if (score > best) {
        best = score;
        matched = candidate;
      }
    }
    if (best > 0) {
      const brightness = entry.mag ?? 6;
      results.push({ entry, score: best - brightness, matched });
    }
  }

  results.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.primary.localeCompare(b.entry.primary),
  );
  return results.slice(0, Math.max(1, limit));
}
