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
  | "moon"
  | "shower";

export interface SearchEntry {
  id: string;
  kind: SkyObjectKind;
  primary: string;
  aliases: string[];
  ra: number | null;
  dec: number | null;
  mag: number | null;
  activity?: MeteorActivity;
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
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  ν: "nu",
  ξ: "xi",
  ο: "omicron",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  ς: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/**
 * Fold a display name into a comparable key: lower-case, Greek letters
 * expanded to Latin names, diacritics stripped, punctuation collapsed.
 * "Boötes", "BOOTES" and "boötes" all become "bootes"; "α Cyg" becomes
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
    const kind = kindFromId(id);
    if (!kind) continue;
    add(
      id,
      kind,
      object.name || titleFromId(id),
      [],
      object.ra ?? null,
      object.dec ?? null,
      null,
      object.activity,
    );
  }

  return { entries };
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

/**
 * Prefix-first ranked search over primary names and aliases. Brighter
 * objects win ties, so "sir" returns Sirius before an obscure aid star.
 */
export function searchSky(
  index: SearchIndex,
  query: string,
  limit = 20,
): SearchResult[] {
  const needle = normalizeName(query);
  if (!needle) return [];

  const results: SearchResult[] = [];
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
    (a, b) => b.score - a.score || a.entry.primary.localeCompare(b.entry.primary),
  );
  return results.slice(0, Math.max(1, limit));
}
