import { lazy, Suspense, useContext } from "react";
import CurrentWeather from "@/components/weather/CurrentWeather";
import HourlyForecast from "@/components/weather/HourlyForecast";
import TodaysForecast from "@/components/weather/TodayWeather";
import AirQuality from "@/components/weather/AirQuality";
import WeeklyForecast from "@/components/weather/WeeklyForecast";
import WeatherAlerts from "@/components/weather/WeatherAlerts";
import { LocationContext } from "@/context/LocationContext";
import useCombinedForecast from "@/hooks/weather/useCombinedForecast";

const LocationMap = lazy(() => import("@/components/weather/LocationMap"));

export default function WeatherPage() {
  const { location } = useContext(LocationContext)!;
  // The hero, hourly, today and weekly sections all read the same combined
  // forecast request. When it fails with no data, the hero's error card is the
  // one retry surface; don't stack three more identical cards below it.
  const { data, error } = useCombinedForecast(
    location.latitude,
    location.longitude,
  );
  const forecastUnavailable = Boolean(error) && !data;

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12">
        <WeatherAlerts />
      </div>
      <div className="col-span-12">
        <CurrentWeather />
      </div>
      {forecastUnavailable ? null : (
        <>
          <div className="col-span-12">
            <HourlyForecast />
          </div>
          <div className="col-span-12">
            <TodaysForecast />
          </div>
        </>
      )}
      <div className="col-span-12">
        <AirQuality />
      </div>
      {forecastUnavailable ? null : (
        <div className="col-span-12">
          <WeeklyForecast />
        </div>
      )}
      <div className="col-span-12">
        {/* 432px = card border + p-5 + title + mt-3 + the 350px map, measured. */}
        <Suspense fallback={<div className="rounded-box skeleton h-[432px]" />}>
          <LocationMap />
        </Suspense>
      </div>
    </div>
  );
}
