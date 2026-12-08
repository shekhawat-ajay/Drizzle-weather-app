import { useContext } from "react";
import { LocationContext } from "@/context/LocationContext";
import useCurrentWeather from "@/hooks/weather/useCurrentWeather";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import useDailyForecast from "@/hooks/weather/useDailyForecast";
import { weatherImageMap } from "@/utils/maps/weatherImageMap";
import { uvIndexImageMap } from "@/utils/maps/uvIndexImageMap";
import { getWindDirection } from "@/utils/maps/getWindDirection";
import { ResultType } from "@/schema/location";
import { useUnits } from "@/context/UnitsContext";
import { Eye, Star } from "lucide-react";
import { convertTemp, convertWindSpeed, speedUnit, tempUnit } from "@/utils/unitConversions";
import { fmtDateLong, fmtTimeFromISO, getNowAsUTC, parseAsUTC } from "@/utils/formatters";
import ErrorRetry from "@/components/ErrorRetry";
import useFavorites from "@/hooks/useFavorites";
import getTodayIndex from "@/utils/weather/getTodayIndex";
import { cn } from "@/utils/cn";

const STAT_TILE =
  "flex flex-col items-center justify-center rounded-field bg-base-300 px-2 py-3 text-center";

export default function CurrentWeather() {
  const { location } = useContext(LocationContext) as unknown as {
    location: ResultType;
  };
  const { units } = useUnits();
  const { data, isLoading, error, mutate } = useCurrentWeather(
    location.latitude,
    location.longitude,
  );
  const { data: hourlyData } = useHourlyForecast(
    location.latitude,
    location.longitude,
  );
  const { data: dailyData } = useDailyForecast(
    location.latitude,
    location.longitude,
  );

  const { name, country, admin1: state } = location;
  const { isFav, toggle } = useFavorites();
  const fav = isFav(location);
  const weatherInfo = data?.current;

  const {
    time,
    temperature2M: temperature,
    apparentTemperature,
    relativeHumidity2M: relativeHumidity,
    windSpeed10M: windSpeed,
    windDirection10M: windDirDegrees,
    uvIndex,
    weatherCode,
    isDay,
  } = weatherInfo || {};

  const getWeatherImage = (isDay: number, weatherCode: number) => {
    const imageCode = isDay ? `${weatherCode}d` : `${weatherCode}n`;
    return weatherImageMap[imageCode];
  };

  const setUvIndexImage = (uv: number) => {
    const floorUvIndex = Math.floor(uv);
    if (floorUvIndex < 1) return uvIndexImageMap[1];
    if (floorUvIndex > 11) return uvIndexImageMap[11];
    return uvIndexImageMap[floorUvIndex];
  };

  // Extract visibility from the nearest minutely15 forecast (full scan, no early break)
  let visibilityVal: number | null = null;
  if (hourlyData?.minutely15) {
    const nowMs = getNowAsUTC(location.timezone ?? "UTC");
    const times = hourlyData.minutely15.time;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < times.length; i++) {
      const ms = parseAsUTC(times[i]!).getTime();
      const diff = Math.abs(ms - nowMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    visibilityVal = hourlyData.minutely15.visibility[closestIdx] ?? null;
  }

  const visibilityText = visibilityVal != null 
    ? (units === "imperial" 
        ? `${(visibilityVal / 1609.34).toFixed(1)} mi` 
        : `${(visibilityVal / 1000).toFixed(1)} km`)
    : "--";

  const { imageSrc, description: imageDescription } =
    (weatherInfo && getWeatherImage(isDay!, weatherCode!)) || {};
  const date = weatherInfo ? fmtDateLong(time!) : "";
  const lastUpdatedTime = weatherInfo ? fmtTimeFromISO(time!) : "";

  const todayIdx = getTodayIndex(
    dailyData?.daily?.time,
    location.timezone ?? "UTC",
  );
  const todayMax = dailyData?.daily?.apparentTemperatureMax?.[todayIdx];
  const todayMin = dailyData?.daily?.apparentTemperatureMin?.[todayIdx];
  const todayRange =
    todayMax != null && todayMin != null
      ? `H ${Math.round(convertTemp(todayMax, units) ?? 0)}${tempUnit(units)} · L ${Math.round(convertTemp(todayMin, units) ?? 0)}${tempUnit(units)}`
      : null;

  const isDaylight = isDay === 1;
  const heroSurface = isDaylight
    ? "bg-linear-to-b from-hero-day-start via-hero-day-mid to-hero-day-end"
    : "bg-linear-to-b from-hero-night-start via-hero-night-mid to-hero-night-end";

  return (
    <div
      className={cn(
        "card relative overflow-hidden border border-base-content/10",
        heroSurface,
      )}
    >
      {error && (
        <div className="card-body p-5 sm:p-6">
          <ErrorRetry
            message={(error as Error).message || "Failed to load current weather."}
            onRetry={() => mutate?.()}
          />
        </div>
      )}
      {isLoading ? (
        <div className="absolute inset-0">
          <div className="skeleton h-full w-full"></div>
        </div>
      ) : (
        <div className="card-body grid items-center gap-6 p-5 sm:p-6 md:grid-cols-12">
          {/* Location Info */}
          <div className="col-span-1 md:col-span-4 text-center md:text-left">
            <p className="text-xs text-base-content/70">{date}</p>
            <div className="flex items-center justify-center md:justify-start gap-2 mt-1">
              <h2 className="text-2xl font-semibold tracking-tight text-base-content sm:text-3xl">{name}</h2>
              <button
                onClick={() => toggle(location)}
                aria-label={fav ? "Remove from favorites" : "Add to favorites"}
                title={fav ? "Remove favorite" : "Add favorite"}
                className={`btn btn-circle btn-sm btn-ghost ${fav ? "text-primary" : ""}`}
              >
                <Star
                  size={16}
                  fill={fav ? "currentColor" : "none"}
                  strokeWidth={fav ? 1.5 : 1.8}
                  className="shrink-0"
                />
              </button>
            </div>
            <p className="text-sm text-base-content/70">
              {state}, {country}
            </p>
            <p className="mt-2 text-xs text-base-content/70">
              Updated at {lastUpdatedTime}
            </p>
          </div>

          {/* Weather Icon & Temp */}
          <div className="col-span-1 md:col-span-4 flex flex-col items-center text-center">
            <img
              className="size-28 sm:size-32"
              src={imageSrc}
              alt={`${imageDescription}`}
            />
            <p className="mb-2 text-sm text-base-content/70">{imageDescription}</p>
            <p className="text-4xl font-bold text-base-content sm:text-5xl">{Math.round(convertTemp(temperature, units) ?? 0)}
            {tempUnit(units)}</p>
            {todayRange ? (
              <p className="mt-2 font-mono text-xs text-base-content/70 tabular-nums">
                {todayRange}
              </p>
            ) : null}
          </div>

          {/* Stats */}
          <div className="col-span-1 md:col-span-4">
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <img
                    className="size-8"
                    src="/thermometer-celsius.svg"
                    alt="feels like"
                  />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {Math.round(convertTemp(apparentTemperature, units) ?? 0)}
                  {tempUnit(units)}
                </p>
                <p className="text-xs text-base-content/70">Feels like</p>
              </div>
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <img className="size-8" src="/humidity.svg" alt="humidity" />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {relativeHumidity}%
                </p>
                <p className="text-xs text-base-content/70">Humidity</p>
              </div>
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <img className="size-8" src="/wind.svg" alt="wind speed" />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {convertWindSpeed(windSpeed, units)}
                </p>
                <p className="text-xs text-base-content/70">{speedUnit(units)}</p>
              </div>
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <img
                    className="size-8"
                    src="/compass.svg"
                    alt="wind direction"
                  />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {getWindDirection(windDirDegrees ?? 0)} {windDirDegrees}°
                </p>
                <p className="text-xs text-base-content/70">Wind Dir.</p>
              </div>
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <Eye
                    className="size-7 text-base-content"
                    strokeWidth={1.5}
                  />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {visibilityText}
                </p>
                <p className="text-xs text-base-content/70">Visibility</p>
              </div>
              <div className={STAT_TILE}>
                <div className="flex h-8 items-center justify-center">
                  <img
                    className="size-8"
                    src={setUvIndexImage(uvIndex ?? 0)?.imageSrc}
                    alt="UV Index"
                  />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base-content">
                  {uvIndex?.toFixed(1) ?? "--"}
                </p>
                <p className="text-xs text-base-content/70">UV Index</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
