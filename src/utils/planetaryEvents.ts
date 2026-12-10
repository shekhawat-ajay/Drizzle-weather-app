import { Body, Elongation, Illumination } from "astronomy-engine";

export type PlanetaryEventKind = "Opposition" | "Conjunction" | "Max Elongation";

export interface PlanetaryEvent {
  planet: string;
  body: Body;
  kind: PlanetaryEventKind;
  date: Date;
  elongation: number;
  magnitude: number | null;
  description: string;
  viewing: string;
}

const PLANETS: { name: string; body: Body }[] = [
  { name: "Mercury", body: Body.Mercury },
  { name: "Venus", body: Body.Venus },
  { name: "Mars", body: Body.Mars },
  { name: "Jupiter", body: Body.Jupiter },
  { name: "Saturn", body: Body.Saturn },
  { name: "Uranus", body: Body.Uranus },
  { name: "Neptune", body: Body.Neptune },
];

export function describeEvent(
  kind: PlanetaryEventKind,
  elongation: number,
): { description: string; viewing: string } {
  if (kind === "Opposition") {
    return {
      description: "Rises at sunset; visible all night.",
      viewing: elongation > 170 ? "Excellent" : "Good",
    };
  }
  if (kind === "Max Elongation") {
    return {
      description: "Best at dawn or dusk.",
      viewing: elongation >= 30 ? "Good" : elongation >= 18 ? "Fair" : "Low",
    };
  }
  return {
    description: "Passes behind the Sun.",
    viewing: "Not observable",
  };
}

function computeEvents(): PlanetaryEvent[] {
  const now = new Date();
  const events: PlanetaryEvent[] = [];
  const DAYS = 365;
  const STEP_MS = 24 * 3600000; // 1 day

  for (const { name, body } of PLANETS) {
    const series: { t: number; e: number }[] = [];
    for (let d = 0; d <= DAYS; d++) {
      const date = new Date(now.getTime() + d * STEP_MS);
      try {
        const e = Elongation(body, date).elongation;
        series.push({ t: date.getTime(), e });
      } catch {
        /* ignore */
      }
    }
    for (let i = 1; i < series.length - 1; i++) {
      const prev = series[i - 1]!.e;
      const cur = series[i]!.e;
      const next = series[i + 1]!.e;
      const isPeak = cur > prev && cur >= next;
      const isValley = cur < prev && cur <= next;
      if (!isPeak && !isValley) continue;
      const date = new Date(series[i]!.t);
      let kind: PlanetaryEventKind | null = null;
      if (isPeak) {
        if (name === "Mercury" || name === "Venus") {
          if (cur >= 18) kind = "Max Elongation";
        } else if (cur >= 150) kind = "Opposition";
      }
      if (isValley && cur <= 10) kind = "Conjunction";
      if (!kind) continue;
      let mag: number | null = null;
      try {
        mag = Illumination(body, date).mag;
      } catch {
        /* ignore */
      }
      const { description, viewing } = describeEvent(kind, cur);
      events.push({
        planet: name,
        body,
        kind,
        date,
        elongation: cur,
        magnitude: mag,
        description,
        viewing,
      });
    }
  }

  events.sort((a, b) => a.date.getTime() - b.date.getTime());
  const filtered: PlanetaryEvent[] = [];
  for (const ev of events) {
    const last = filtered[filtered.length - 1];
    if (
      last &&
      last.planet === ev.planet &&
      last.kind === ev.kind &&
      Math.abs(ev.date.getTime() - last.date.getTime()) < 20 * 24 * 3600000
    ) {
      if (ev.elongation > last.elongation) filtered[filtered.length - 1] = ev;
      continue;
    }
    filtered.push(ev);
  }

  return filtered.slice(0, 12);
}

let cachedEvents: PlanetaryEvent[] | null = null;

/**
 * Scanning 365 days × 7 planets with the astronomy engine takes ~0.5 s.
 * Call only after paint; the result is cached for later mounts.
 */
export function getPlanetaryEvents(): PlanetaryEvent[] {
  if (cachedEvents === null) cachedEvents = computeEvents();
  return cachedEvents;
}

/** Synchronous read for mounts after the first scan; null before it runs. */
export function peekPlanetaryEvents(): PlanetaryEvent[] | null {
  return cachedEvents;
}
