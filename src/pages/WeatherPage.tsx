import { lazy, Suspense } from "react";
import CurrentWeather from "@/components/weather/CurrentWeather";
import HourlyForecast from "@/components/weather/HourlyForecast";
import TodaysForecast from "@/components/weather/TodayWeather";
import AirQuality from "@/components/weather/AirQuality";
import WeeklyForecast from "@/components/weather/WeeklyForecast";
import WeatherAlerts from "@/components/weather/WeatherAlerts";

const LocationMap = lazy(() => import("@/components/weather/LocationMap"));

export default function WeatherPage() {
  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12">
        <WeatherAlerts />
      </div>
      <div className="col-span-12">
        <CurrentWeather />
      </div>
      <div className="col-span-12">
        <HourlyForecast />
      </div>
      <div className="col-span-12">
        <TodaysForecast />
      </div>
      <div className="col-span-12">
        <AirQuality />
      </div>
      <div className="col-span-12">
        <WeeklyForecast />
      </div>
      <div className="col-span-12">
        {/* 432px = card border + p-5 + title + mt-3 + the 350px map, measured. */}
        <Suspense fallback={<div className="rounded-box skeleton h-[432px]" />}>
          <LocationMap />
        </Suspense>
      </div>
    </div>
  );
}
