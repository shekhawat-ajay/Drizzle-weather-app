import { useEffect, useMemo, useState } from "react";
import { getNextShowers } from "@/data/meteorShowers";
import {
  getPlanetaryEvents,
  peekPlanetaryEvents,
} from "@/utils/planetaryEvents";
import { fmtTime } from "@/utils/formatters";
import type { EclipseEvent, SeasonData } from "@/types/astronomy";

export type UpcomingEventKind =
  | "season"
  | "solar"
  | "lunar"
  | "planet"
  | "meteor";

export interface UpcomingEventStatus {
  label: string;
  tone: "primary" | "accent" | "ghost";
}

export interface UpcomingEvent {
  id: string;
  kind: UpcomingEventKind;
  date: Date;
  /** True for date-only events (meteor peaks); formatted in UTC. */
  dateOnly?: boolean;
  title: string;
  detail: string;
  meta: string[];
  status: UpcomingEventStatus | null;
  /** Planet name for the custom planetary glyph. */
  planet?: string;
}

function planetTone(viewing: string): UpcomingEventStatus["tone"] {
  if (viewing === "Low") return "accent";
  if (viewing === "Not observable") return "ghost";
  return "primary";
}

/**
 * One chronological list of everything the page shows: seasons, eclipses,
 * planetary events and meteor peaks. Planetary events are scanned off the
 * render path; the page waits for them so the lead event stays stable.
 */
export default function useUpcomingEvents({
  nextSeason,
  upcomingEclipses,
  tz,
  latitude,
}: {
  nextSeason: SeasonData;
  upcomingEclipses: EclipseEvent[];
  tz: string;
  latitude: number;
}): { events: UpcomingEvent[] | null } {
  const [planetary, setPlanetary] = useState(() => peekPlanetaryEvents());

  useEffect(() => {
    if (planetary) return;
    let cancelled = false;
    const id = setTimeout(() => {
      if (cancelled) return;
      try {
        setPlanetary(getPlanetaryEvents());
      } catch {
        // A failed scan must not strand the page on its skeleton; the
        // season, eclipse and meteor events still stand on their own.
        setPlanetary([]);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [planetary]);

  const events = useMemo(() => {
    if (!planetary) return null;

    const now = Date.now();
    const list: UpcomingEvent[] = [];

    if (nextSeason.date.getTime() >= now) {
      const northern = latitude >= 0;
      const june = /june/i.test(nextSeason.name);
      list.push({
        id: `season-${nextSeason.date.getTime()}`,
        kind: "season",
        date: nextSeason.date,
        title: nextSeason.name.replace(/(Solstice|Equinox)$/i, (word) =>
          word.toLowerCase(),
        ),
        detail: /equinox/i.test(nextSeason.name)
          ? "Day and night are nearly equal."
          : june === northern
            ? "Longest day of the year."
            : "Shortest day of the year.",
        meta: [],
        status: null,
      });
    }

    for (const eclipse of upcomingEclipses) {
      if (eclipse.peak.getTime() < now) continue;
      const solar = eclipse.kind === "solar";
      list.push({
        id: `${eclipse.kind}-${eclipse.peak.getTime()}`,
        kind: eclipse.kind,
        date: eclipse.peak,
        title: `${eclipse.type} ${eclipse.kind} eclipse`,
        detail: solar
          ? "Moon crosses in front of the Sun."
          : "Moon enters Earth's shadow.",
        meta: [`Peak ${fmtTime(eclipse.peak, tz)}`],
        status: {
          label: eclipse.isLocal ? "Visible here" : "Not visible here",
          tone: eclipse.isLocal ? "primary" : "ghost",
        },
      });
    }

    for (const event of planetary) {
      if (event.date.getTime() < now) continue;
      // Elongation and magnitude say nothing useful at conjunction.
      const numeric = event.kind !== "Conjunction";
      list.push({
        id: `planet-${event.planet}-${event.date.getTime()}`,
        kind: "planet",
        planet: event.planet,
        date: event.date,
        title: `${event.planet} ${event.kind.toLowerCase()}`,
        detail: event.description,
        meta: numeric
          ? [
              `Elongation ${event.elongation.toFixed(0)}°`,
              ...(event.magnitude != null
                ? [`mag ${event.magnitude.toFixed(1)}`]
                : []),
            ]
          : [],
        status: { label: event.viewing, tone: planetTone(event.viewing) },
      });
    }

    for (const { shower, peakDate, active } of getNextShowers(8)) {
      if (peakDate.getTime() < now) continue;
      // The shower peak is a calendar date. Rebuild it at noon UTC so it
      // formats as the same day in every time zone.
      const dateOnly = new Date(
        Date.UTC(
          peakDate.getFullYear(),
          peakDate.getMonth(),
          peakDate.getDate(),
          12,
        ),
      );
      list.push({
        id: `meteor-${shower.name}-${peakDate.getTime()}`,
        kind: "meteor",
        date: dateOnly,
        dateOnly: true,
        title: `${shower.name} peak`,
        detail: shower.description,
        meta: [
          `ZHR ${shower.zhr}`,
          `${shower.velocityKms} km/s`,
          `Radiant ${shower.radiant}`,
        ],
        status: active ? { label: "Active now", tone: "accent" } : null,
      });
    }

    list.sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        a.title.localeCompare(b.title),
    );
    return list;
  }, [planetary, nextSeason, upcomingEclipses, tz, latitude]);

  return { events };
}
