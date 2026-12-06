import { useMemo } from "react";
import { Info, Sunset } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import type {
  SunData,
  SunPositionData,
  NextRiseSetData,
} from "@/types/astronomy";
import { fmtTime } from "@/utils/formatters";

interface TwilightTableProps {
  sun: SunData;
  sunPosition: SunPositionData;
  nextRiseSet: NextRiseSetData; // Used for "True Night" duration calculations spanning across midnight
  timezone?: string;
}

const safeDiff = (d1: Date | null, d2: Date | null) => {
  if (!d1 || !d2) return null;
  return Math.abs(d1.getTime() - d2.getTime());
};

const formatDur = (ms: number | null) => {
  if (ms === null) return "--";
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

export default function TwilightTable({
  sun,
  sunPosition,
  nextRiseSet,
  timezone,
}: TwilightTableProps) {
  const rows = useMemo(() => {
    // Compute Durations
    const civilMs = safeDiff(sun.sunrise, sun.civilDawn);
    const nauticalMs = safeDiff(sun.civilDawn, sun.nauticalDawn);
    const astroMs = safeDiff(sun.nauticalDawn, sun.astronomicalDawn);
    const dayMs = safeDiff(sun.sunset, sun.sunrise);

    // True Night: From today's astronomical dusk to tomorrow's astronomical dawn
    let nightMs: number | null = null;
    if (sun.astronomicalDusk && nextRiseSet.nextAstronomicalDawn) {
      nightMs =
        nextRiseSet.nextAstronomicalDawn.getTime() -
        sun.astronomicalDusk.getTime();
      if (nightMs < 0) nightMs = null; // Failsafe
    }

    // Current altitude to highlight the active row
    const alt = sunPosition.altitude;

    // Row data
    return [
      {
        id: "day",
        name: "Daytime",
        tooltip:
          "The sun is completely above the horizon. Full daylight conditions.",
        elevation: "> 0°",
        isActive: alt > 0,
        morning: sun.sunrise ? fmtTime(sun.sunrise, timezone) : "--",
        evening: sun.sunset ? fmtTime(sun.sunset, timezone) : "--",
        duration: formatDur(dayMs),
      },
      {
        id: "civil",
        name: "Civil Twilight",
        tooltip:
          "Enough light for most outdoor activities without artificial lighting. Only the brightest stars/planets are visible.",
        elevation: "0° to -6°",
        isActive: alt <= 0 && alt > -6,
        morning:
          sun.civilDawn && sun.sunrise
            ? `${fmtTime(sun.civilDawn, timezone)} – ${fmtTime(sun.sunrise, timezone)}`
            : "--",
        evening:
          sun.sunset && sun.civilDusk
            ? `${fmtTime(sun.sunset, timezone)} – ${fmtTime(sun.civilDusk, timezone)}`
            : "--",
        duration: formatDur(civilMs),
      },
      {
        id: "nautical",
        name: "Nautical Twilight",
        tooltip:
          "Horizon remains visible. General outlines of shapes are visible, but outdoor activities require artificial light.",
        elevation: "-6° to -12°",
        isActive: alt <= -6 && alt > -12,
        morning:
          sun.nauticalDawn && sun.civilDawn
            ? `${fmtTime(sun.nauticalDawn, timezone)} – ${fmtTime(sun.civilDawn, timezone)}`
            : "--",
        evening:
          sun.civilDusk && sun.nauticalDusk
            ? `${fmtTime(sun.civilDusk, timezone)} – ${fmtTime(sun.nauticalDusk, timezone)}`
            : "--",
        duration: formatDur(nauticalMs),
      },
      {
        id: "astronomical",
        name: "Astronomical Twilight",
        tooltip:
          "The sky starts to look truly dark. Excellent for stargazing, except for faint deep-sky objects depending on light pollution.",
        elevation: "-12° to -18°",
        isActive: alt <= -12 && alt > -18,
        morning:
          sun.astronomicalDawn && sun.nauticalDawn
            ? `${fmtTime(sun.astronomicalDawn, timezone)} – ${fmtTime(sun.nauticalDawn, timezone)}`
            : "--",
        evening:
          sun.nauticalDusk && sun.astronomicalDusk
            ? `${fmtTime(sun.nauticalDusk, timezone)} – ${fmtTime(sun.astronomicalDusk, timezone)}`
            : "--",
        duration: formatDur(astroMs),
      },
      {
        id: "night",
        name: "True Night",
        tooltip:
          "The sun does not contribute any light to the sky. Optimal conditions for astronomical observations.",
        elevation: "< -18°",
        isActive: alt <= -18,
        morning: sun.astronomicalDawn
          ? `Ends ${fmtTime(sun.astronomicalDawn, timezone)}`
          : "--",
        evening: sun.astronomicalDusk
          ? `Starts ${fmtTime(sun.astronomicalDusk, timezone)}`
          : "--",
        duration: formatDur(nightMs),
      },
    ];
  }, [sun, sunPosition.altitude, nextRiseSet, timezone]);

  return (
    <section className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-3 p-4 sm:p-5">
        <SectionHeader
          icon={Sunset}
          label="Twilight phases"
          color="text-accent"
        />

        <div className="hidden overflow-x-auto md:block">
          <table className="table-sm table w-full text-left">
            <thead>
              <tr className="text-base-content/60 text-xs tracking-wider uppercase">
                <th className="font-medium">Phase</th>
                <th className="font-medium">Elevation</th>
                <th className="font-medium">Morning</th>
                <th className="font-medium">Evening</th>
                <th className="text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-base-content/5 divide-y">
              {rows.map((r, i) => (
                <tr
                  key={r.id}
                  className={
                    r.isActive ? "bg-primary/10" : "hover:bg-base-300/40"
                  }
                >
                  <td className="py-3">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          r.isActive ? "text-primary" : "text-base-content"
                        }`}
                      >
                        {r.name}
                      </span>
                      <div
                        className={`tooltip ${
                          i < 2 ? "tooltip-bottom" : "tooltip-top"
                        } tooltip-right before:w-48 before:whitespace-normal z-50`}
                        data-tip={r.tooltip}
                      >
                        <Info
                          className="text-base-content/60 hover:text-base-content/80 h-3.5 w-3.5 cursor-help transition-colors"
                          aria-label={`About ${r.name}`}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="text-base-content/70 whitespace-nowrap">
                    {r.elevation}
                  </td>
                  <td className="text-base-content/80 whitespace-nowrap font-mono text-xs tabular-nums">
                    {r.morning}
                  </td>
                  <td className="text-base-content/80 whitespace-nowrap font-mono text-xs tabular-nums">
                    {r.evening}
                  </td>
                  <td className="text-base-content/90 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                    {r.duration}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="divide-base-content/10 divide-y md:hidden">
          {rows.map((r) => (
            <div
              key={r.id}
              className={`py-3 ${r.isActive ? "bg-primary/10 -mx-4 px-4 sm:-mx-5 sm:px-5" : ""}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <dt
                  className={`min-w-0 flex-1 text-sm font-medium ${
                    r.isActive ? "text-primary" : "text-base-content"
                  }`}
                >
                  {r.name}
                </dt>
                <dd className="text-base-content/60 shrink-0 font-mono text-xs">
                  {r.elevation}
                </dd>
              </div>
              <dd className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-base-content/60 text-xs">Morning</p>
                  <p className="font-mono text-xs tabular-nums">{r.morning}</p>
                </div>
                <div>
                  <p className="text-base-content/60 text-xs">Evening</p>
                  <p className="font-mono text-xs tabular-nums">{r.evening}</p>
                </div>
                <div>
                  <p className="text-base-content/60 text-xs">Duration</p>
                  <p className="font-mono text-xs tabular-nums">{r.duration}</p>
                </div>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
