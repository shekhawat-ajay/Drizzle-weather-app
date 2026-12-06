import { useMemo } from "react";
import type { AstronomyData } from "@/types/astronomy";
import type { CelestialStatus } from "@/types/celestial";
import { fmtTime, fmtAzimuth, fmtDurationMs } from "@/utils/formatters";
import {
  ArrowUp,
  ArrowDown,
  Compass,
  Info,
  Star,
  Sun as SunIcon,
  Eye,
} from "lucide-react";

import CelestialIcon from "@/components/astronomy/CelestialIcon";

const MAG_TOOLTIP =
  "Visual magnitude measures brightness as seen from Earth. Lower = brighter. Negative values are very bright (e.g. Venus at −4). Above +6 needs a telescope.";

const ELEV_TOOLTIP =
  "Elevation angle: the height of the object in degrees relative to your horizon. 90° is directly overhead, 0° is on the horizon, and negative values are below the horizon.";

const AZIMUTH_TOOLTIP =
  "Compass direction of the object in degrees. 0° is North (0°), 90° is East (90°), 180° is South (180°), and 270° is West (270°).";

const VISIBILITY_TOOLTIP =
  "Observational conditions based on angular separation (elongation) from the Sun, altitude, and twilight phases.";

/** Merged data for a single row */
interface MergedPlanet {
  name: string;
  altitude: number;
  azimuth: number;
  isAboveHorizon: boolean;
  magnitude: number;
  state: "ABOVE" | "BELOW" | null;
  pastLabel: string;
  futureLabel: string;
  elongation: number | null;
  visibilityNote: string;
  pastType: "RISE" | "SET" | null;
  futureType: "RISE" | "SET" | null;
  pastTimestamp: Date | null;
  futureTimestamp: Date | null;
}

function mergePlanetData(
  data: AstronomyData,
  celestial: CelestialStatus[],
): MergedPlanet[] {
  const nowMs = Date.now();

  // 1. Synthesize Sun
  const { sun, sunPosition } = data;
  const sunEvents = [
    { type: "RISE" as const, ts: sun.sunrise },
    { type: "SET" as const, ts: sun.sunset },
    { type: "RISE" as const, ts: data.nextRiseSet.nextSunrise },
    { type: "SET" as const, ts: data.nextRiseSet.prevSunset },
  ].filter((e) => e.ts !== null) as { type: "RISE" | "SET"; ts: Date }[];

  const pastSunEvents = sunEvents.filter((e) => e.ts.getTime() <= nowMs).sort((a, b) => b.ts.getTime() - a.ts.getTime());
  const futureSunEvents = sunEvents.filter((e) => e.ts.getTime() > nowMs).sort((a, b) => a.ts.getTime() - b.ts.getTime());
  
  const pastSun = pastSunEvents[0] || null;
  const futureSun = futureSunEvents[0] || null;

  const sunRow: MergedPlanet = {
    name: "Sun",
    altitude: sunPosition.altitude,
    azimuth: sunPosition.azimuth,
    isAboveHorizon: sunPosition.isAboveHorizon,
    magnitude: -26.74, 
    state: sunPosition.isAboveHorizon ? "ABOVE" : "BELOW",
    pastType: pastSun?.type || null,
    pastTimestamp: pastSun?.ts || null,
    pastLabel: pastSun ? `${fmtDurationMs(nowMs - pastSun.ts.getTime())} ago` : "--",
    futureType: futureSun?.type || null,
    futureTimestamp: futureSun?.ts || null,
    futureLabel: futureSun ? `in ${fmtDurationMs(futureSun.ts.getTime() - nowMs)}` : "--",
    elongation: null,
    visibilityNote: "Our closest star. NEVER look directly without a solar filter.",
  };

  // 2. Synthesize Moon
  const { moonPosition } = data;
  let pastMoonLabel = "--";
  let futureMoonLabel = "--";
  const prevMoon = moonPosition.previousEvent;
  const nextMoon = moonPosition.nextEvent;

  if (prevMoon) pastMoonLabel = `${fmtDurationMs(nowMs - prevMoon.getTime())} ago`;
  if (nextMoon) futureMoonLabel = `in ${fmtDurationMs(nextMoon.getTime() - nowMs)}`;

  const moonRow: MergedPlanet = {
    name: "Moon",
    altitude: moonPosition.altitude,
    azimuth: moonPosition.azimuth,
    isAboveHorizon: moonPosition.isAboveHorizon,
    magnitude: -12.7, 
    state: moonPosition.isAboveHorizon ? "ABOVE" : "BELOW",
    pastType: moonPosition.isAboveHorizon ? "RISE" : "SET",
    pastTimestamp: prevMoon,
    pastLabel: pastMoonLabel,
    futureType: moonPosition.isAboveHorizon ? "SET" : "RISE",
    futureTimestamp: nextMoon,
    futureLabel: futureMoonLabel,
    elongation: null,
    visibilityNote: "Visible consistently except during New Moon phases.",
  };

  // 3. Process Planets
  const celestialMap = new Map<string, CelestialStatus>();
  for (const c of celestial) celestialMap.set(c.body, c);

  const planetRows: MergedPlanet[] = data.planets.map((p) => {
    const c = celestialMap.get(p.name);
    return {
      name: p.name,
      altitude: p.altitude,
      azimuth: p.azimuth,
      isAboveHorizon: p.isAboveHorizon,
      magnitude: p.magnitude,
      state: c?.state ?? null,
      pastLabel: c?.pastLabel ?? "",
      futureLabel: c?.futureLabel ?? "",
      elongation: c?.elongation ?? null,
      visibilityNote: c?.visibilityNote ?? "",
      pastType: c?.pastEvent?.type ?? null,
      futureType: c?.futureEvent?.type ?? null,
      pastTimestamp: c?.pastEvent?.timestamp ?? null,
      futureTimestamp: c?.futureEvent?.timestamp ?? null,
    };
  });

  return [sunRow, moonRow, ...planetRows];
}

/* ── Component ── */

interface CelestialTableProps {
  data: AstronomyData;
  celestial: CelestialStatus[];
  timezone?: string | undefined;
}

export default function CelestialTable({
  data,
  celestial,
  timezone,
}: CelestialTableProps) {
  const merged = useMemo(
    () => mergePlanetData(data, celestial),
    [data, celestial],
  );

  return (
    <>
      {/* ── Desktop: Table (hidden on mobile) ── */}
      <div className="hidden overflow-x-auto md:block">
        <table className="table-sm table w-full">
          <thead>
            <tr className="text-base-content/60 border-b border-primary/10 text-xs tracking-wider uppercase">
              <th className="pl-5 font-medium">Body</th>
              <th className="font-medium">Status</th>
              <th className="font-medium">Last Event</th>
              <th className="font-medium">Next Event</th>
              <th className="font-medium">
                <div
                  className="tooltip tooltip-bottom z-[100]"
                  data-tip={ELEV_TOOLTIP}
                >
                  <button
                    type="button"
                    className="inline-flex cursor-help items-center gap-1"
                    aria-label="What is elevation?"
                  >
                    <ArrowUp size={12} />
                    Elev
                    <Info className="text-base-content/60 h-3 w-3" />
                  </button>
                </div>
              </th>
              <th className="font-medium">
                <div
                  className="tooltip tooltip-bottom z-[100]"
                  data-tip={AZIMUTH_TOOLTIP}
                >
                  <button
                    type="button"
                    className="inline-flex cursor-help items-center gap-1"
                    aria-label="What is azimuth?"
                  >
                    <Compass size={12} />
                    Azimuth
                    <Info className="text-base-content/60 h-3 w-3" />
                  </button>
                </div>
              </th>
              <th className="font-medium">
                <div
                  className="tooltip tooltip-bottom z-[100]"
                  data-tip={MAG_TOOLTIP}
                >
                  <button
                    type="button"
                    className="inline-flex cursor-help items-center gap-1"
                    aria-label="What is magnitude?"
                  >
                    <Star size={12} />
                    Mag
                    <Info className="text-base-content/60 h-3 w-3" />
                  </button>
                </div>
              </th>
              <th className="pr-5 font-medium">
                <div
                  className="tooltip tooltip-bottom z-[100] tooltip-left"
                  data-tip={VISIBILITY_TOOLTIP}
                >
                  <button
                    type="button"
                    className="inline-flex cursor-help items-center gap-1"
                    aria-label="What is visibility?"
                  >
                    <Eye size={12} />
                    Visibility
                    <Info className="text-base-content/60 h-3 w-3" />
                  </button>
                </div>
              </th>
            </tr>
          </thead>

          <tbody>
            {merged.map((p) => (
              <tr
                key={p.name}
                className="hover:bg-base-200/60 border-b border-primary/5 transition-colors"
              >
                {/* Body name */}
                <td className="pl-5">
                  <div className="flex items-center gap-2">
                    <CelestialIcon name={p.name} className="text-primary/80" size={16} />
                    <span className="text-base-content font-medium">
                      {p.name}
                    </span>
                  </div>
                </td>

                {/* State badge */}
                <td>
                  <StateBadge state={p.state} />
                </td>

                {/* Past event */}
                <td>
                  <div className="flex flex-col items-start gap-0.5">
                    {p.pastTimestamp ? (
                      <span className="text-base-content/70 text-xs">
                        {p.pastType === "RISE" ? "↑" : "↓"}{" "}
                        {fmtTime(p.pastTimestamp, timezone)}
                      </span>
                    ) : null}
                    <span className="text-base-content/60 text-xs">
                      {p.pastLabel}
                    </span>
                  </div>
                </td>

                {/* Future event */}
                <td>
                  <div className="flex flex-col items-start gap-0.5">
                    {p.futureTimestamp ? (
                      <span className="text-base-content text-xs font-medium">
                        {p.futureType === "RISE" ? "↑" : "↓"}{" "}
                        {fmtTime(p.futureTimestamp, timezone)}
                      </span>
                    ) : null}
                    <span className="text-xs font-medium text-primary">
                      {p.futureLabel}
                    </span>
                  </div>
                </td>

                {/* Elevation */}
                <td>
                  <div className="flex items-center gap-1">
                    {p.isAboveHorizon ? (
                       <ArrowUp size={14} className="text-primary" />
                    ) : (
                       <ArrowDown size={14} className="text-base-content/60" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        p.isAboveHorizon
                          ? "text-primary"
                          : "text-base-content/60"
                      }`}
                    >
                      {p.altitude.toFixed(1)}°
                    </span>
                  </div>
                </td>

                {/* Azimuth */}
                <td>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base-content text-sm font-medium">
                      {p.azimuth.toFixed(1)}°
                    </span>
                    <span className="text-base-content/60 text-xs">
                      {fmtAzimuth(p.azimuth)}
                    </span>
                  </div>
                </td>

                {/* Magnitude */}
                <td>
                  <span className="text-base-content text-sm font-medium">
                    {p.magnitude.toFixed(1)}
                  </span>
                </td>

                {/* Visibility */}
                <td className="pr-5">
                  {p.elongation !== null ? (
                    <div className="flex flex-col items-start gap-0.5">
                      <span className="text-base-content/60 inline-flex items-center gap-1 text-xs">
                        <SunIcon size={10} className="text-accent" />
                        {p.elongation.toFixed(0)}° from Sun
                      </span>
                      <span className="text-base-content/60 max-w-[180px] text-xs leading-relaxed">
                        {p.visibilityNote}
                      </span>
                    </div>
                  ) : (
                    <span className="text-base-content/60 text-xs">
                      {p.visibilityNote || "--"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Mobile: compact definition list (hidden on desktop) ── */}
      <div className="divide-y divide-base-content/10 md:hidden">
        {merged.map((p) => (
          <div key={p.name} className="py-4 first:pt-0 last:pb-0">
            {/* Header: name + state */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CelestialIcon name={p.name} className="text-primary/80" size={18} />
                <span className="text-base-content text-base font-semibold">
                  {p.name}
                </span>
              </div>
              <StateBadge state={p.state} />
            </div>

            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-xs">
              <dt className="text-base-content/60">Last event</dt>
              <dd className="text-base-content/70">
                {p.pastTimestamp ? (
                  <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                    <span>
                      {p.pastType === "RISE" ? "↑" : "↓"}{" "}
                      {fmtTime(p.pastTimestamp, timezone)}
                    </span>
                    <span className="text-base-content/60">{p.pastLabel}</span>
                  </span>
                ) : (
                  <span className="text-base-content/60">{p.pastLabel || "--"}</span>
                )}
              </dd>

              <dt className="text-base-content/60">Next event</dt>
              <dd className="text-primary font-medium">
                {p.futureTimestamp ? (
                  <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                    <span>
                      {p.futureType === "RISE" ? "↑" : "↓"}{" "}
                      {fmtTime(p.futureTimestamp, timezone)}
                    </span>
                    <span>{p.futureLabel}</span>
                  </span>
                ) : (
                  <span>{p.futureLabel || "--"}</span>
                )}
              </dd>

              <dt className="text-base-content/60">Elevation</dt>
              <dd>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    p.isAboveHorizon ? "text-primary" : "text-base-content/60"
                  }`}
                >
                  {p.isAboveHorizon ? (
                    <ArrowUp size={14} aria-hidden="true" />
                  ) : (
                    <ArrowDown size={14} aria-hidden="true" />
                  )}
                  {p.altitude.toFixed(1)}°
                </span>
              </dd>

              <dt className="text-base-content/60">Azimuth</dt>
              <dd className="text-base-content font-medium">
                {p.azimuth.toFixed(1)}°{" "}
                <span className="text-base-content/60 font-normal">
                  {fmtAzimuth(p.azimuth)}
                </span>
              </dd>

              <dt className="text-base-content/60">Magnitude</dt>
              <dd className="text-base-content inline-flex items-center gap-1 font-medium">
                <Star size={12} className="text-accent" aria-hidden="true" />
                {p.magnitude.toFixed(1)}
              </dd>

              <dt className="text-base-content/60">Visibility</dt>
              <dd className="text-base-content/70 leading-relaxed">
                {p.elongation !== null ? (
                  <span className="mb-0.5 flex items-center gap-1">
                    <SunIcon size={10} className="text-accent" aria-hidden="true" />
                    {p.elongation.toFixed(0)}° from Sun
                  </span>
                ) : null}
                {p.visibilityNote || "--"}
              </dd>
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}

/* ── Shared state badge ── */

function StateBadge({ state }: { state: "ABOVE" | "BELOW" | null }) {
  if (state === "ABOVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-1 text-xs font-medium text-primary">
        Above
      </span>
    );
  }
  if (state === "BELOW") {
    return (
      <span className="bg-base-content/5 text-base-content/60 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium">
        Below
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-1 text-xs font-medium text-accent">
      Unknown
    </span>
  );
}
