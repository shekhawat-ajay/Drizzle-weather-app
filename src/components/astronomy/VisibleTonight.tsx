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

/** These bodies can pass a magnitude cutoff under dark skies but need optics. */
const TELESCOPE_ONLY = new Set(["Uranus", "Neptune"]);

interface VisibleItem {
  status: CelestialStatus;
  mag: number;
  upNow: boolean;
  note: string;
}

/**
 * What's up tonight - naked-eye filter over existing celestial + planet data.
 * Rule: mag <= 6 (naked eye) AND (above now OR rises within 12h)
 * AND not lost in sun glare (elongation >= 15deg unless already above).
 * Uranus and Neptune are excluded even when their magnitude squeaks under 6.
 */
function selectVisibleItems(
  astronomyData: AstronomyData,
  celestialData: CelestialStatus[],
): VisibleItem[] {
  const magByName = new Map(
    astronomyData.planets.map((planet) => [planet.name, planet.magnitude]),
  );

  return celestialData
    .filter((status) => {
      if (TELESCOPE_ONLY.has(status.body)) return false;
      const mag = magByName.get(status.body);
      if (mag == null || mag > 6) return false;
      const upNow = status.state === "ABOVE";
      const risesSoon =
        status.futureEvent?.type === "RISE" &&
        (status.futureDuration ?? Infinity) <= TWELVE_H_MS;
      if (!upNow && !risesSoon) return false;
      if (!upNow && status.elongation != null && status.elongation < 15)
        return false;
      return true;
    })
    .map((status) => ({
      status,
      mag: magByName.get(status.body) as number,
      upNow: status.state === "ABOVE",
      note: status.visibilityNote || status.futureLabel,
    }))
    .sort((a, b) => a.mag - b.mag);
}

/**
 * Visible tonight: naked eye — targets grouped by availability, so the answer
 * to "what can I look at right now" is separated from "what rises later".
 */
export default function VisibleTonight({
  astronomyData,
  celestialData,
}: VisibleTonightProps) {
  const items = useMemo(
    () => selectVisibleItems(astronomyData, celestialData),
    [astronomyData, celestialData],
  );

  const groups = useMemo(
    () =>
      [
        {
          key: "up",
          label: "Up now",
          hint: "Above the horizon",
          items: items.filter((item) => item.upNow),
        },
        {
          key: "later",
          label: "Rising later",
          hint: "Climbs within 12 h",
          items: items.filter((item) => !item.upNow),
        },
      ].filter((group) => group.items.length > 0),
    [items],
  );

  return (
    <section className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-3 p-5">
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {groups.map((group) => (
              <div key={group.key} className="min-w-0">
                <div className="mb-2 flex items-baseline gap-2">
                  <h4 className="text-base-content text-xs font-semibold tracking-wider uppercase">
                    {group.label}
                  </h4>
                  <span className="text-base-content/50 text-xs">
                    {group.items.length}
                  </span>
                  <span
                    className="bg-base-content/10 h-px flex-1"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-base-content/50 mb-1 text-[11px]">
                  {group.hint}
                </p>

                <ul className="divide-base-content/10 divide-y">
                  {group.items.map(({ status, mag, upNow, note }) => (
                    <li key={status.body}>
                      <Link
                        to={`/astronomy/${status.body.toLowerCase()}`}
                        className="hover:bg-base-300/40 -mx-2 flex min-h-11 items-start gap-3 rounded-field px-2 py-2.5 transition-colors"
                      >
                        <CelestialIcon
                          name={status.body}
                          size={18}
                          className="text-primary mt-0.5 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <p className="text-base-content text-sm font-semibold">
                              {status.body}
                            </p>
                            <p className="text-base-content/60 font-mono text-xs tabular-nums">
                              mag {mag.toFixed(1)}
                            </p>
                            {status.futureEvent?.timestamp ? (
                              <span className="ml-auto">
                                <CountdownBadge
                                  target={status.futureEvent.timestamp}
                                  label={
                                    upNow &&
                                    status.futureEvent.type === "SET"
                                      ? "Sets"
                                      : "Rises"
                                  }
                                  className={
                                    upNow
                                      ? "badge-primary badge-outline"
                                      : "badge-ghost"
                                  }
                                />
                              </span>
                            ) : null}
                          </div>
                          <p className="text-base-content/60 mt-0.5 line-clamp-2 text-xs leading-relaxed">
                            {note}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
