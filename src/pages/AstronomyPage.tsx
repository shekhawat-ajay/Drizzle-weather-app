import { use } from "react";
import { Outlet } from "react-router";
import { LocationContext } from "@/context/LocationContext";
import { ResultType } from "@/schema/location";
import useAstronomy from "@/hooks/astronomy/useAstronomy";
import useCelestial from "@/hooks/astronomy/useCelestial";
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

  const astronomyData = useAstronomy(
    location.latitude,
    location.longitude,
    location.timezone,
    cloudCover,
    elevationM
  );

  const celestialData = useCelestial(location.latitude, location.longitude, elevationM);

  const liveStargazing = useStargazingIndex(
    location.latitude,
    location.longitude,
    tz,
    astronomyData.moon.illuminationFraction,
    astronomyData.sunPosition.altitude,
    astronomyData.moonPosition.altitude,
    astronomyData.sunPosition.isAboveHorizon,
  );

  const contextValue: AstronomyOutletContext = {
    location,
    tz,
    cloudCover,
    elevationM,
    astronomyData,
    celestialData,
    liveStargazing,
  };

  return (
    <div className="space-y-4 overflow-x-clip">
      <AstroHero
        location={location}
        timezone={tz}
        stargazing={liveStargazing ?? astronomyData.stargazing}
        isDaytime={astronomyData.sunPosition.isAboveHorizon}
      />

      {/* ── Tabs Navigation ── */}
      <CelestialNav />

      {/* ── Subpage Content ── */}
      <div className="animate-fade-in">
        <Outlet context={contextValue} />
      </div>
    </div>
  );
}
