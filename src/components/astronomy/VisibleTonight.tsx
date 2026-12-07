import { useMemo } from "react";
import { Link } from "react-router";
import { Eye } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CelestialIcon from "@/components/astronomy/CelestialIcon";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import type { AstronomyData } from "@/types/astronomy";
import type { CelestialStatus } from "@/types/celestial";

interface VisibleTonightProps {
  astronomyData: AstronomyData;
  celestialData: CelestialStatus[];
  timezone?: string;
}

const TWELVE_H_MS = 12 * 3600_000;

/**
 * What's up tonight - naked-eye filter over existing celestial + planet data.
 * Rule: mag <= 6 (naked eye) AND (above now OR rises within 12h)
 * AND not lost in sun glare (elongation >= 15° unless already above).
 */
export default function VisibleTonight({ astronomyData, celestialData, timezone }: VisibleTonightProps) {
  void timezone;
  const items = useMemo(() => {
    const magByName = new Map(astronomyData.planets.map((p) => [p.name, p.magnitude]));
    return celestialData
      .filter((c) => {
        const mag = magByName.get(c.body);
        if (mag == null || mag > 6) return false;
        const upNow = c.state === "ABOVE";
        const risesSoon =
          c.futureEvent?.type === "RISE" && (c.futureDuration ?? Infinity) <= TWELVE_H_MS;
        if (!upNow && !risesSoon) return false;
        if (!upNow && c.elongation != null && c.elongation < 15) return false;
        return true;
      })
      .map((c) => ({
        status: c,
        mag: magByName.get(c.body) as number,
        upNow: c.state === "ABOVE",
      }))
      .sort((a, b) => a.mag - b.mag);
  }, [astronomyData.planets, celestialData]);

  return (
    <section className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-2 p-5">
        <SectionHeader
          icon={Eye}
          label="Visible tonight: naked eye"
          color="text-primary"
          trailing={
            items.length > 0 ? (
              <span className="text-base-content/60 text-xs">
                {items.length} object{items.length === 1 ? "" : "s"}
              </span>
            ) : null
          }
        />

        {items.length === 0 ? (
          <p className="text-base-content/60 text-sm">
            No naked-eye planets tonight. Try the Moon and ISS.
          </p>
        ) : (
          <ul className="-my-1 divide-y divide-base-content/10">
            {items.map(({ status, mag, upNow }) => {
              const note = status.visibilityNote || status.futureLabel;
              return (
                <li key={status.body}>
                  <Link
                    to={`/astronomy/${status.body.toLowerCase()}`}
                    className="hover:bg-base-300/60 -mx-2 flex min-h-11 items-start gap-3 rounded-field px-2 py-3 transition-colors"
                  >
                    <CelestialIcon
                      name={status.body}
                      size={18}
                      className="text-primary/80 mt-0.5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="text-base-content text-sm font-semibold">
                          {status.body}
                        </p>
                        <p className="text-base-content/60 font-mono text-xs">
                          mag {mag.toFixed(1)}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <span
                          className={`badge badge-sm ${
                            upNow ? "badge-primary badge-outline" : "badge-ghost"
                          }`}
                        >
                          {upNow ? "Up now" : "Rises soon"}
                        </span>
                        {status.futureEvent?.timestamp ? (
                          <CountdownBadge
                            target={status.futureEvent.timestamp}
                            label={
                              upNow && status.futureEvent.type === "SET"
                                ? "Sets"
                                : "Rises"
                            }
                            className={
                              upNow
                                ? "badge-primary badge-outline"
                                : "badge-ghost"
                            }
                          />
                        ) : null}
                      </div>
                      <p className="text-base-content/60 mt-1 line-clamp-2 text-xs leading-relaxed">
                        {note}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
