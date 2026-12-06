import { useOutletContext } from "react-router";
import type { ReactNode } from "react";
import {
  Moon,
  ArrowDownToLine,
  ArrowUpFromLine,
  Eclipse,
  Sparkles,
  Info,
  type LucideIcon,
} from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import MoonPositionArc from "@/components/astronomy/MoonPositionArc";
import MoonPhaseTimeline from "@/components/astronomy/MoonPhaseTimeline";
import MoonCalendar from "@/components/astronomy/MoonCalendar";
import { fmtTime, fmtShortDate } from "@/utils/formatters";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

function HighlightCard({
  icon: Icon,
  tone,
  label,
  value,
  unit,
  sub,
  info,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  unit?: string;
  sub: string;
  info?: string;
  children?: ReactNode;
}) {
  return (
    <div className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-1.5 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Icon size={14} className={tone} />
          <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
            {label}
          </p>
          {info ? (
            <span className="tooltip tooltip-top" data-tip={info}>
              <button
                type="button"
                className="text-base-content/60 hover:text-base-content cursor-help"
                aria-label={`Info about ${label}`}
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </span>
          ) : null}
        </div>
        <p className="text-base-content font-mono text-xl font-semibold tabular-nums">
          {value}
          {unit ? (
            <span className="text-base-content/60 ml-1 text-sm font-normal">
              {unit}
            </span>
          ) : null}
        </p>
        <p className="text-base-content/60 text-xs">{sub}</p>
        {children}
      </div>
    </div>
  );
}

export default function MoonPage() {
  const { tz, astronomyData } = useOutletContext<AstronomyOutletContext>();
  const { moon, moonPosition, fullMoonCycle, distanceExtremes, supermoonInfo } =
    astronomyData;

  const moonBelow = !moonPosition.isAboveHorizon;
  const moonriseTime = moonBelow
    ? moonPosition.nextEvent
    : moonPosition.previousEvent;

  const moonsetTime = moonBelow
    ? moonPosition.previousEvent
    : moonPosition.nextEvent;

  const nextFullMoon =
    fullMoonCycle.upcoming.find((p) => p.phaseName === "Full Moon") ?? null;

  const lunarEclipses = astronomyData.upcomingEclipses
    .filter((e) => e.kind === "lunar")
    .slice(0, 2);

  return (
    <section aria-label="Moon" className="space-y-4">
      <div>
        <SectionHeader icon={Moon} label="Moon" color="text-primary" />

        <div className="card border border-primary/15 bg-base-200">
          <div className="card-body gap-5 p-4 sm:p-5 md:flex-row md:items-center md:gap-6">
            <img
              src={fullMoonCycle.current.icon}
              alt={fullMoonCycle.current.phaseName}
              className="mx-auto size-28 shrink-0 rounded-full object-cover ring-1 ring-primary/20 sm:size-36 md:mx-0"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.src = fullMoonCycle.current.iconFallback;
              }}
            />

            <div className="min-w-0 flex-1">
              <p className="text-base-content text-2xl font-semibold tracking-tight">
                {fullMoonCycle.current.phaseName}
              </p>
              <p className="text-base-content/60 mt-0.5 font-mono text-xs tabular-nums">
                {Math.round(fullMoonCycle.current.illuminationPercent)}%
                illuminated · {Math.round(fullMoonCycle.current.exactAngle)}°
              </p>
              <p className="text-base-content/70 mt-2 text-sm">
                {nextFullMoon
                  ? `Next full moon ${fmtShortDate(nextFullMoon.time)}, in ${Math.max(0, Math.round(nextFullMoon.daysFromNow))} days.`
                  : "Next full moon date unavailable."}
              </p>

              <dl className="border-base-content/10 mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-4">
                <div>
                  <dt className="text-base-content/60 text-xs">Moonrise</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {fmtTime(moonriseTime, tz)}
                  </dd>
                  <dd className="mt-1">
                    <CountdownBadge target={moonriseTime} className="badge-primary" />
                  </dd>
                </div>
                <div>
                  <dt className="text-base-content/60 text-xs">Moonset</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {fmtTime(moonsetTime, tz)}
                  </dd>
                  <dd className="mt-1">
                    <CountdownBadge target={moonsetTime} className="badge-primary" />
                  </dd>
                </div>
                <div>
                  <dt className="text-base-content/60 text-xs">Moon age</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {moon.moonAge.toFixed(1)} days
                  </dd>
                </div>
                <div>
                  <dt className="text-base-content/60 text-xs">Distance</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {(moon.distanceKm / 1000).toFixed(0)}k km
                  </dd>
                  <dd className="text-base-content/60 mt-1 text-xs">
                    {moon.distanceKm < 363300
                      ? "Near perigee"
                      : moon.distanceKm > 405500
                        ? "Near apogee"
                        : "Average distance"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>

      <MoonPositionArc
        moonPosition={moonPosition}
        phaseIcon={moon.icon}
        timezone={tz}
      />

      <MoonPhaseTimeline phases={fullMoonCycle.upcoming} />

      <MoonCalendar />

      <section aria-label="Moon highlights">
        <SectionHeader
          icon={Sparkles}
          label="Highlights"
          color="text-primary"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <HighlightCard
            icon={ArrowDownToLine}
            tone="text-primary"
            label="Next perigee"
            value={(distanceExtremes.nextPerigee.distanceKm / 1000).toFixed(0)}
            unit="k km"
            sub={fmtShortDate(distanceExtremes.nextPerigee.time)}
            info="The point in the Moon's orbit closest to Earth."
          >
            {distanceExtremes.nextPerigee.isClosest ? (
              <div>
                <span className="badge badge-sm badge-primary">
                  Closest this year
                </span>
              </div>
            ) : null}
          </HighlightCard>

          <HighlightCard
            icon={ArrowUpFromLine}
            tone="text-primary"
            label="Next apogee"
            value={(distanceExtremes.nextApogee.distanceKm / 1000).toFixed(0)}
            unit="k km"
            sub={fmtShortDate(distanceExtremes.nextApogee.time)}
            info="The point in the Moon's orbit farthest from Earth."
          />

          {lunarEclipses.map((eclipse, i) => (
            <HighlightCard
              key={eclipse.peak.getTime()}
              icon={Eclipse}
              tone="text-primary"
              label={i === 0 ? "Next eclipse" : "Later eclipse"}
              value={eclipse.type}
              sub={fmtShortDate(eclipse.peak)}
            >
              <div className="flex flex-wrap items-center gap-2">
                {eclipse.isLocal ? (
                  <span className="badge badge-sm badge-accent">Visible</span>
                ) : null}
                <CountdownBadge
                  target={eclipse.peak}
                  className="badge-primary"
                />
              </div>
            </HighlightCard>
          ))}

          {supermoonInfo.nextSupermoon ? (
            <HighlightCard
              icon={Sparkles}
              tone="text-accent"
              label="Supermoon"
              value="Full moon"
              sub={`+${(supermoonInfo.nextSupermoon.sizeRatioVsAverage - 1).toFixed(2)}x visual scale`}
            >
              <CountdownBadge
                target={supermoonInfo.nextSupermoon.fullMoonTime}
                className="badge-accent"
              />
            </HighlightCard>
          ) : null}
        </div>
      </section>
    </section>
  );
}
