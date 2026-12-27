import { use } from "react";
import { Outlet } from "react-router";
import { LocationContext } from "@/context/LocationContext";
import { ResultType } from "@/schema/location";
import useAstronomy from "@/hooks/astronomy/useAstronomy";
import useAstronomyEngine from "@/hooks/astronomy/useAstronomyEngine";
import useStargazingIndex from "@/hooks/astronomy/useStargazingIndex";
import useElevation from "@/hooks/useElevation";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import { getNowAsUTC, parseAsUTC } from "@/utils/formatters";

import AstroHero from "@/components/astronomy/AstroHero";
import CelestialNav from "@/components/astronomy/CelestialNav";
import type { AstronomyData } from "@/types/astronomy";
import type { CelestialStatus } from "@/types/celestial";
import type { StargazingResult } from "@/utils/astronomy";

export interface AstronomyOutletContext {
  location: ResultType;
  tz: string;
  cloudCover: number | null;
  elevationM: number;
  astronomyData: AstronomyData;
  celestialData: CelestialStatus[];
  liveStargazing: StargazingResult | null;
}

const TAB_SKELETON_WIDTHS = [112, 118, 107, 76, 88, 117, 72];

function AstronomySkeleton() {
  return (
    <div className="min-h-[70vh] space-y-4" aria-busy="true">
      <p className="sr-only">Loading astronomy…</p>

      {/* Mirrors AstroHero: title block on the left, verdict block on the right. */}
      <div
        className="card border-base-content/10 bg-base-200 border"
        aria-hidden="true"
      >
        <div className="card-body gap-6 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="skeleton size-6 shrink-0 rounded-full" />
              <div className="skeleton h-8 w-36 rounded" />
            </div>
            <div className="skeleton mt-2 h-5 w-40 rounded" />
            <div className="skeleton mt-0.5 h-4 w-52 rounded" />
          </div>

          <div className="border-base-content/10 mt-1 w-full border-t pt-5 md:mt-0 md:w-60 md:border-t-0 md:border-l md:pt-0 md:pl-6">
            <div className="skeleton h-4 w-24 rounded" />
            <div className="skeleton mt-1 h-9 w-28 rounded" />
            <div className="skeleton mt-1 h-[22.8px] w-full rounded" />
          </div>
        </div>
      </div>

      {/* Mirrors CelestialNav's tab bar: same wrapping rows at every width. */}
      <div
        className="tabs tabs-box mx-auto flex max-w-full flex-wrap justify-center"
        aria-hidden="true"
      >
        {TAB_SKELETON_WIDTHS.map((width, index) => (
          <div
            key={index}
            className="skeleton h-11 shrink-0 rounded-field"
            style={{ width }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The astronomy engine runs in a worker, so the shell paints immediately and the
 * main thread stays free while the year-scan work happens. This component holds
 * the skeleton until the engine returns both data sets.
 */
export default function AstronomyPage() {
  const { location } = use(LocationContext) as unknown as {
    location: ResultType;
  };

  const tz = location.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  const { data: hourlyData } = useHourlyForecast(
    location.latitude,
    location.longitude
  );

  let cloudCover: number | null = null;
  const hourly = hourlyData?.hourly;
  if (hourly?.time && hourly?.cloudCover) {
    const nowMs = getNowAsUTC(tz);
    let curIdx = 0;
    for (let i = 0; i < hourly.time.length; i++) {
       const ms = parseAsUTC(hourly.time[i]!).getTime();
       if (ms <= nowMs) curIdx = i;
    }
    cloudCover = hourly.cloudCover[curIdx] ?? null;
  }

  const { elevation } = useElevation(location.latitude, location.longitude);
  const elevationM = elevation ?? 0;

  const { staticData, positions, celestial } = useAstronomyEngine(
    location.latitude,
    location.longitude,
    tz,
    elevationM
  );

  const astronomyData = useAstronomy(staticData, positions, cloudCover);

  const liveStargazing = useStargazingIndex(
    location.latitude,
    location.longitude,
    tz,
    astronomyData?.moon.illuminationFraction,
    astronomyData?.sunPosition.altitude,
    astronomyData?.moonPosition.altitude,
    astronomyData?.sunPosition.isAboveHorizon,
  );

  if (!astronomyData || !celestial) {
    return <AstronomySkeleton />;
  }

  const contextValue: AstronomyOutletContext = {
    location,
    tz,
    cloudCover,
    elevationM,
    astronomyData,
    celestialData: celestial,
    liveStargazing,
  };

  return (
    <div className="min-h-[70vh] space-y-4 overflow-x-clip">
      <AstroHero
        location={location}
        timezone={tz}
        stargazing={liveStargazing ?? astronomyData.stargazing}
        isDaytime={astronomyData.sunPosition.isAboveHorizon}
      />

      {/* Tabs navigation */}
      <CelestialNav />

      {/* Subpage content */}
      <div>
        <Outlet context={contextValue} />
      </div>
    </div>
  );
}
