import { useMemo } from "react";
import { Body, Elongation, Illumination } from "astronomy-engine";
import { Orbit, Sun, Star } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import CelestialIcon from "@/components/astronomy/CelestialIcon";
import { fmtShortDate } from "@/utils/formatters";

type EventKind = "Opposition" | "Conjunction" | "Max Elongation";

interface PlanetEvent {
  kind: EventKind;
  date: Date;
  elongation: number;
  magnitude: number | null;
  description: string;
  viewing: string;
}

const BODY_BY_NAME: Record<string, Body> = {
  Mercury: Body.Mercury,
  Venus: Body.Venus,
  Mars: Body.Mars,
  Jupiter: Body.Jupiter,
  Saturn: Body.Saturn,
  Uranus: Body.Uranus,
  Neptune: Body.Neptune,
};

function describeEvent(
  planet: string,
  kind: EventKind,
  elongation: number,
): { description: string; viewing: string } {
  if (kind === "Opposition") {
    return {
      description: `${planet} opposite the Sun: rises at sunset, visible all night high in the sky.`,
      viewing: elongation > 170 ? "Excellent" : "Good",
    };
  }
  if (kind === "Max Elongation") {
    return {
      description: `${planet} farthest from the Sun: best chance low near horizon at dawn/dusk.`,
      viewing:
        elongation >= 30
          ? "Prominent"
          : elongation >= 18
            ? "Best window"
            : "Low",
    };
  }
  return {
    description: `${planet} behind the Sun: not observable.`,
    viewing: "Not visible",
  };
}

function computeForPlanet(planet: string, body: Body): PlanetEvent[] {
  const now = new Date();
  const DAYS = 365;
  const STEP_MS = 24 * 3600000;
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
  const found: PlanetEvent[] = [];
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
      if (planet === "Mercury" || planet === "Venus") {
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
    const { description, viewing } = describeEvent(planet, kind, cur);
    found.push({
      kind,
      date,
      elongation: cur,
      magnitude: mag,
      description,
      viewing,
    });
  }
  // de-dupe same-kind within 20d, keep strongest
  const filtered: PlanetEvent[] = [];
  for (const ev of found.sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  )) {
    const last = filtered[filtered.length - 1];
    if (
      last &&
      last.kind === ev.kind &&
      Math.abs(ev.date.getTime() - last.date.getTime()) < 20 * 24 * 3600000
    ) {
      if (ev.elongation > last.elongation)
        filtered[filtered.length - 1] = ev;
      continue;
    }
    filtered.push(ev);
  }
  return filtered.slice(0, 3);
}

function kindBadge(kind: EventKind): string {
  if (kind === "Opposition") return "badge-primary";
  if (kind === "Max Elongation") return "badge-accent";
  return "badge-ghost";
}

export default function PlanetNextEvents({
  planetName,
}: {
  planetName: string;
}) {
  const body = BODY_BY_NAME[planetName];
  const events = useMemo(
    () => (body ? computeForPlanet(planetName, body) : []),
    [planetName, body],
  );

  if (!body || events.length === 0) return null;

  return (
    <section aria-label={`Next events: ${planetName}`}>
      <SectionHeader
        icon={Orbit}
        label={`Next events: ${planetName}`}
        color="text-primary"
      />
      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body p-0">
          <ul className="divide-base-content/10 divide-y">
            {events.map((ev) => (
              <li
                key={`${ev.kind}-${ev.date.toISOString()}`}
                className="flex min-w-0 flex-wrap items-start gap-3 px-4 py-3 sm:px-5"
              >
                <span className="bg-primary/12 text-primary mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                  <CelestialIcon name={planetName} size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base-content text-sm font-semibold">
                      {ev.kind}
                    </p>
                    <span
                      className={`badge badge-sm ${kindBadge(ev.kind)}`}
                    >
                      {ev.viewing}
                    </span>
                  </div>
                  <p className="text-base-content/60 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-mono tabular-nums">
                      {fmtShortDate(ev.date)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sun size={10} className="text-accent" />
                      {ev.elongation.toFixed(0)}°
                    </span>
                    {ev.magnitude != null ? (
                      <span className="inline-flex items-center gap-1">
                        <Star size={10} />
                        mag {ev.magnitude.toFixed(1)}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-base-content/70 mt-1 text-xs leading-relaxed">
                    {ev.description}
                  </p>
                </div>
                <span className="shrink-0">
                  <CountdownBadge target={ev.date} className="badge-ghost" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
