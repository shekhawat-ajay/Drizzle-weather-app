import { useMemo } from "react";
import { Clock, Sunset, Sunrise, Moon } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import { fmtTime } from "@/utils/formatters";
import type { AstronomyData } from "@/types/astronomy";

interface TonightStripProps {
  astronomyData: AstronomyData;
  timezone?: string;
}

interface NightEvent {
  key: string;
  label: string;
  time: Date;
  icon: typeof Sunset;
  tone: "accent" | "primary" | "muted";
  hint?: string;
}

const TONE_CHIP: Record<NightEvent["tone"], string> = {
  accent: "bg-accent/15 text-accent",
  primary: "bg-primary/15 text-primary",
  muted: "bg-base-content/5 text-base-content/60",
};

/**
 * Tonight at a glance — a dense chronological schedule: sunset -> civil /
 * nautical / astronomical dusk -> moonrise / moonset -> next sunrise. Every
 * event is visible without scrolling; the next one is highlighted and carries
 * a live countdown.
 */
export default function TonightStrip({ astronomyData, timezone }: TonightStripProps) {
  const { sun, nextRiseSet } = astronomyData;

  const events = useMemo<NightEvent[]>(() => {
    const raw: Array<Omit<NightEvent, "time"> & { time: Date | null }> = [
      {
        key: "sunset",
        label: "Sunset",
        time: sun.sunset,
        icon: Sunset,
        tone: "accent",
        hint: "Golden hour ends",
      },
      {
        key: "civilDusk",
        label: "Civil dusk",
        time: sun.civilDusk,
        icon: Clock,
        tone: "accent",
        hint: "Brightest stars appear",
      },
      {
        key: "nauticalDusk",
        label: "Nautical dusk",
        time: sun.nauticalDusk,
        icon: Clock,
        tone: "primary",
        hint: "Horizon fades",
      },
      {
        key: "astroDusk",
        label: "True night",
        time: sun.astronomicalDusk,
        icon: Moon,
        tone: "primary",
        hint: "Best darkness",
      },
      {
        key: "moonrise",
        label: "Moonrise",
        time: nextRiseSet.nextMoonrise,
        icon: Moon,
        tone: "primary",
      },
      {
        key: "moonset",
        label: "Moonset",
        time: nextRiseSet.nextMoonset,
        icon: Moon,
        tone: "muted",
      },
      {
        key: "sunrise",
        label: "Sunrise",
        time: nextRiseSet.nextSunrise,
        icon: Sunrise,
        tone: "accent",
        hint: "Night ends",
      },
    ];

    return raw
      .filter((event): event is NightEvent => event.time !== null)
      .sort((a, b) => a.time.getTime() - b.time.getTime());
  }, [sun, nextRiseSet]);

  if (events.length === 0) return null;

  const now = Date.now();
  const nextKey =
    events.find((event) => event.time.getTime() > now)?.key ?? null;

  return (
    <section className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-3 p-5">
        <SectionHeader
          icon={Clock}
          label="Tonight at a glance"
          color="text-primary"
        />

        <ol className="divide-base-content/10 divide-y">
          {events.map((event) => {
            const isPast = event.time.getTime() <= now;
            const isNext = event.key === nextKey;
            const Icon = event.icon;

            return (
              <li
                key={event.key}
                className={`flex items-center gap-3 py-2.5 ${
                  isNext ? "rounded-field bg-primary/10 -mx-2 px-2" : ""
                }`}
              >
                <span
                  className={`w-16 shrink-0 font-mono text-sm tabular-nums ${
                    isPast
                      ? "text-base-content/60"
                      : "text-base-content font-semibold"
                  }`}
                >
                  {fmtTime(event.time, timezone)}
                </span>

                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${TONE_CHIP[event.tone]}`}
                >
                  <Icon size={14} aria-hidden="true" />
                </span>

                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm ${
                      isPast && !isNext
                        ? "text-base-content/70"
                        : "text-base-content font-medium"
                    }`}
                  >
                    {event.label}
                  </span>
                  {event.hint ? (
                    <span className="text-base-content/60 block text-xs">
                      {event.hint}
                    </span>
                  ) : null}
                </span>

                {isNext ? (
                  <CountdownBadge
                    target={event.time}
                    className="badge-primary badge-outline"
                  />
                ) : isPast ? (
                  <span className="text-base-content/40 shrink-0 text-xs">
                    passed
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
