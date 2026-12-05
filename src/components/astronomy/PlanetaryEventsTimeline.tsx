import { useEffect, useState } from "react";
import { Body, Elongation, Illumination } from "astronomy-engine";
import CelestialIcon from "@/components/astronomy/CelestialIcon";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { Orbit, CalendarDays, Eye, Star, Info, Sun } from "lucide-react";
import { fmtShortDate } from "@/utils/formatters";

type EventKind = "Opposition" | "Conjunction" | "Max Elongation";

interface PlanetaryEvent {
  planet: string;
  body: Body;
  kind: EventKind;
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

function describeEvent(planet: string, kind: EventKind, elongation: number): { description: string; viewing: string } {
  if (kind === "Opposition") {
    return {
      description: `${planet} is opposite the Sun: it rises at sunset and stays visible all night.`,
      viewing: elongation > 170 ? "Excellent" : "Good",
    };
  }
  if (kind === "Max Elongation") {
    return {
      description: `${planet} is farthest from the Sun: best chance is low near the horizon at dawn or dusk.`,
      viewing: elongation >= 30 ? "Prominent" : elongation >= 18 ? "Best window" : "Low",
    };
  }
  return {
    description: `${planet} is behind the Sun and not observable.`,
    viewing: "Not visible",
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
      } catch { /* ignore */ }
    }
    for (let i = 1; i < series.length - 1; i++) {
      const prev = series[i - 1]!.e;
      const cur = series[i]!.e;
      const next = series[i + 1]!.e;
      const isPeak = cur > prev && cur >= next;
      const isValley = cur < prev && cur <= next;
      if (!isPeak && !isValley) continue;
      const date = new Date(series[i]!.t);
      let kind: EventKind | null = null;
      if (isPeak) {
        if (name === "Mercury" || name === "Venus") {
          if (cur >= 18) kind = "Max Elongation";
        } else if (cur >= 150) kind = "Opposition";
      }
      if (isValley && cur <= 10) kind = "Conjunction";
      if (!kind) continue;
      let mag: number | null = null;
      try { mag = Illumination(body, date).mag; } catch { /* ignore */ }
      const { description, viewing } = describeEvent(name, kind, cur);
      events.push({ planet: name, body, kind, date, elongation: cur, magnitude: mag, description, viewing });
    }
  }

  events.sort((a, b) => a.date.getTime() - b.date.getTime());
  const filtered: PlanetaryEvent[] = [];
  for (const ev of events) {
    const last = filtered[filtered.length - 1];
    if (last && last.planet === ev.planet && last.kind === ev.kind && Math.abs(ev.date.getTime() - last.date.getTime()) < 20 * 24 * 3600000) {
      if (ev.elongation > last.elongation) filtered[filtered.length - 1] = ev;
      continue;
    }
    filtered.push(ev);
  }

  return filtered.slice(0, 12);
}

let cachedEvents: PlanetaryEvent[] | null = null;

function getEvents(): PlanetaryEvent[] {
  if (cachedEvents === null) cachedEvents = computeEvents();
  return cachedEvents;
}

function kindTint(kind: EventKind): string {
  if (kind === "Opposition") return "bg-primary/10 border-primary/20";
  if (kind === "Max Elongation") return "bg-accent/10 border-accent/20";
  return "bg-base-content/5 border-base-content/10";
}

function kindRule(kind: EventKind): string {
  if (kind === "Opposition") return "border-l-primary/50";
  if (kind === "Max Elongation") return "border-l-accent/50";
  return "border-l-base-content/20";
}

function kindIcon(kind: EventKind): string {
  if (kind === "Opposition") return "text-primary";
  if (kind === "Max Elongation") return "text-accent";
  return "text-base-content/70";
}

function TimelineSkeleton() {
  return (
    <div className="card bg-base-200 border border-base-content/5 p-5">
      <SectionHeader icon={Orbit} label="Planetary Events: Next 12 Months" color="text-primary" />
      <div className="mt-3 space-y-3" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-8 w-8 shrink-0 rounded-full skeleton" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-1/3 rounded skeleton" />
              <div className="h-3 w-2/3 rounded skeleton" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading planetary events…</span>
    </div>
  );
}

export default function PlanetaryEventsTimeline() {
  const [events, setEvents] = useState<PlanetaryEvent[] | null>(null);

  // Scanning 365 days × 7 planets with the astronomy engine is expensive
  // (~0.5 s). Never do it during a React render — that blocks the initial
  // commit. Defer it until after paint and cache the result for later mounts.
  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(() => {
      const result = getEvents();
      if (!cancelled) setEvents(result);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, []);

  if (events === null) return <TimelineSkeleton />;
  if (events.length === 0) return null;

  return (
    <div className="card bg-base-200 border border-base-content/5 p-5">
      <SectionHeader icon={Orbit} label="Planetary Events: Next 12 Months" color="text-primary" />
      <ul className="timeline timeline-vertical timeline-compact timeline-snap-icon">
        {events.map((ev) => (
          <li key={`${ev.planet}-${ev.kind}-${ev.date.toISOString()}`}>
            <hr />
            <div className="timeline-start flex min-w-0 flex-col items-end gap-1">
              <span className="text-xs font-medium whitespace-nowrap flex items-center gap-1">
                <CalendarDays size={12} /> {fmtShortDate(ev.date)}
              </span>
            </div>
            <div className="timeline-middle">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full border ${kindTint(ev.kind)} ${kindIcon(ev.kind)}`}>
                <CelestialIcon name={ev.planet} size={14} />
              </span>
            </div>
            <div className={`timeline-end mb-4 min-w-0 border-l-2 pl-3 text-left ${kindRule(ev.kind)}`}>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-semibold text-[13px] sm:text-sm">{ev.planet}</span>
                <span className={`badge badge-sm max-w-full whitespace-normal text-center leading-tight ${ev.kind === "Opposition" ? "badge-primary" : ev.kind === "Max Elongation" ? "badge-accent" : "badge-ghost"}`}>{ev.kind}</span>
                <span className="inline-flex items-center gap-1 text-xs text-base-content/80"><Sun size={10} /> {ev.elongation.toFixed(0)}°</span>
                {ev.magnitude != null ? (
                  <span className="inline-flex items-center gap-1 text-xs text-base-content/80"><Star size={10} /> mag {ev.magnitude.toFixed(1)}</span>
                ) : null}
                <span className="ml-auto shrink-0"><CountdownBadge target={ev.date} className="badge-ghost" /></span>
              </div>
              <p className="text-xs leading-relaxed text-base-content/90 mt-1.5">{ev.description}</p>
              <p className="mt-1">
                <span className="badge badge-ghost gap-1 max-w-full whitespace-nowrap overflow-hidden text-ellipsis text-xs sm:text-xs"><Eye size={10} className="shrink-0" /> {ev.viewing}</span>
              </p>
            </div>
            <hr />
          </li>
        ))}
      </ul>
      <p className="mt-2 flex items-center gap-1 text-xs text-base-content/60">
        <Info size={10} /> Elongation = Sun-Earth-Planet angle; Opposition ~180° best, Conjunction ~0° hidden.
      </p>
    </div>
  );
}
