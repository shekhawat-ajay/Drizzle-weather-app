import { useOutletContext } from "react-router";
import { Sun, Eclipse } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SunPositionArc from "@/components/astronomy/SunPositionArc";
import TwilightTable from "@/components/astronomy/TwilightTable";
import { fmtTime, fmtDuration, fmtShortDate } from "@/utils/formatters";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

const isPast = (d: Date | null) => d !== null && d.getTime() < Date.now();

export default function SunPage() {
  const { tz, astronomyData } = useOutletContext<AstronomyOutletContext>();
  const { sun, sunPosition, nextRiseSet } = astronomyData;

  const bothSunFuture = !isPast(sun.sunrise) && !isPast(sun.sunset);
  const bothSunPast = isPast(sun.sunrise) && isPast(sun.sunset);

  const sunriseBadgeTarget = bothSunPast
    ? nextRiseSet.nextSunrise
    : sun.sunrise;

  const sunsetBadgeTarget = bothSunFuture
    ? nextRiseSet.prevSunset
    : sun.sunset;

  const solarEclipses = astronomyData.upcomingEclipses
    .filter((e) => e.kind === "solar")
    .slice(0, 2);

  return (
    <section aria-label="Sun" className="space-y-4">
      <div>
        <SectionHeader icon={Sun} label="Sun" color="text-accent" />

        <div className="card border border-accent/15 bg-base-200">
          <div className="card-body gap-4 p-4 sm:p-5 md:flex-row md:items-stretch md:gap-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <img
                  src="/sunrise.svg"
                  alt=""
                  className="h-6 w-6"
                  loading="lazy"
                />
                <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
                  Sunrise
                </p>
              </div>
              <p className="text-base-content mt-2 font-mono text-2xl font-semibold tabular-nums sm:text-3xl">
                {fmtTime(sun.sunrise, tz)}
              </p>
              <p className="text-base-content/60 mt-1 text-xs">
                First light {fmtTime(sun.civilDawn, tz)}
              </p>
              <div className="mt-2">
                <CountdownBadge target={sunriseBadgeTarget} className="badge-accent" />
              </div>
            </div>

            <div className="min-w-0 flex-1 border-t border-accent/10 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <div className="flex items-center gap-2.5">
                <img
                  src="/sunset.svg"
                  alt=""
                  className="h-6 w-6"
                  loading="lazy"
                />
                <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
                  Sunset
                </p>
              </div>
              <p className="text-base-content mt-2 font-mono text-2xl font-semibold tabular-nums sm:text-3xl">
                {fmtTime(sun.sunset, tz)}
              </p>
              <p className="text-base-content/60 mt-1 text-xs">
                Last light {fmtTime(sun.civilDusk, tz)}
              </p>
              <div className="mt-2">
                <CountdownBadge target={sunsetBadgeTarget} className="badge-accent" />
              </div>
            </div>

            <div className="min-w-0 flex-1 border-t border-accent/10 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <div className="flex items-center gap-2.5">
                <img
                  src="/sun.svg"
                  alt=""
                  className="h-6 w-6"
                  loading="lazy"
                />
                <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
                  Day length
                </p>
              </div>
              <p className="text-base-content mt-2 font-mono text-2xl font-semibold tabular-nums sm:text-3xl">
                {fmtDuration(sun.dayLengthMinutes)}
              </p>
              <p className="text-base-content/60 mt-1 text-xs">
                Golden hour {fmtTime(sun.goldenHourStart, tz)}
              </p>
              <div className="mt-2">
                <CountdownBadge
                  target={sun.goldenHourStart}
                  label="Golden hr"
                  className="badge-accent"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <SunPositionArc sunPosition={sunPosition} timezone={tz} />

      <TwilightTable
        sun={sun}
        sunPosition={sunPosition}
        nextRiseSet={nextRiseSet}
        timezone={tz}
      />

      {solarEclipses.length > 0 ? (
        <section aria-label="Upcoming solar eclipses">
          <SectionHeader
            icon={Eclipse}
            label="Upcoming solar eclipses"
            color="text-accent"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {solarEclipses.map((eclipse, i) => (
              <div
                key={eclipse.peak.getTime()}
                className="card border border-accent/15 bg-base-200"
              >
                <div className="card-body gap-2 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
                      {i === 0 ? "Next eclipse" : "Later eclipse"}
                    </p>
                    {eclipse.isLocal ? (
                      <span className="badge badge-sm badge-accent">
                        Visible locally
                      </span>
                    ) : null}
                  </div>
                  <p className="text-base-content text-lg font-semibold capitalize">
                    {eclipse.type}
                  </p>
                  <p className="text-base-content/60 font-mono text-xs tabular-nums">
                    {fmtShortDate(eclipse.peak)}
                  </p>
                  <div>
                    <CountdownBadge
                      target={eclipse.peak}
                      className="badge-accent"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
