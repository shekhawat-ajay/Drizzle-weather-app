import { useContext, type ReactNode } from "react";
import { LocationContext } from "@/context/LocationContext";
import useCurrentWeather from "@/hooks/weather/useCurrentWeather";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import useDailyForecast from "@/hooks/weather/useDailyForecast";
import { weatherImageMap } from "@/utils/maps/weatherImageMap";
import { uvIndexImageMap } from "@/utils/maps/uvIndexImageMap";
import { getWindDirection } from "@/utils/maps/getWindDirection";
import { getWeatherTone } from "@/utils/maps/weatherToneMap";
import { ResultType } from "@/schema/location";
import { useUnits } from "@/context/UnitsContext";
import { Eye, Star } from "lucide-react";
import { convertTemp, convertWindSpeed, speedUnit, tempUnit } from "@/utils/unitConversions";
import { fmtDateLong, fmtTimeFromISO, getNowAsUTC, parseAsUTC } from "@/utils/formatters";
import ErrorRetry from "@/components/ErrorRetry";
import useFavorites from "@/hooks/useFavorites";
import getTodayIndex from "@/utils/weather/getTodayIndex";
import type { UnitSystem } from "@/types/units";

const STAT_TILE =
  "flex flex-col items-center justify-center rounded-field bg-base-300 px-2 py-3 text-center";

/* ── Derived helpers ─────────────────────────────────────────── */

function getWeatherArt(
  isDay: number,
  weatherCode: number,
): { imageSrc?: string; description?: string } {
  const imageCode = `${weatherCode}${isDay ? "d" : "n"}`;
  return weatherImageMap[imageCode] ?? {};
}

function getUvArt(uv: number) {
  const floorUv = Math.floor(uv);
  if (floorUv < 1) return uvIndexImageMap[1];
  if (floorUv > 11) return uvIndexImageMap[11];
  return uvIndexImageMap[floorUv];
}

function getClosestVisibility(
  minutely15: { time: string[]; visibility: number[] } | undefined,
  timezone: string,
): number | null {
  if (!minutely15) return null;

  const nowMs = getNowAsUTC(timezone);
  let closestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < minutely15.time.length; i++) {
    const ms = parseAsUTC(minutely15.time[i]!).getTime();
    const diff = Math.abs(ms - nowMs);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }

  return minutely15.visibility[closestIdx] ?? null;
}

function formatVisibility(value: number | null, units: UnitSystem): string {
  if (value == null) return "--";
  return units === "imperial"
    ? `${(value / 1609.34).toFixed(1)} mi`
    : `${(value / 1000).toFixed(1)} km`;
}

function getTodayRange(
  max: number | undefined,
  min: number | undefined,
  units: UnitSystem,
): string | null {
  if (max == null || min == null) return null;
  return `H ${Math.round(convertTemp(max, units) ?? 0)}${tempUnit(units)} · L ${Math.round(convertTemp(min, units) ?? 0)}${tempUnit(units)}`;
}

function getHeroPeriod(isDay: number | undefined): "day" | "night" {
  return isDay === 1 ? "day" : "night";
}

/* ── Hero sections ───────────────────────────────────────────── */

function StatTile({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: ReactNode;
}) {
  return (
    <div className={STAT_TILE}>
      <div className="flex h-8 items-center justify-center">{icon}</div>
      <p className="text-base-content mt-1.5 w-full text-center text-sm font-semibold whitespace-nowrap tabular-nums">
        <span key={typeof value === "string" ? value : undefined}>{value}</span>
      </p>
      <p className="text-xs text-base-content/70">{label}</p>
    </div>
  );
}

function HeroIdentity({
  name,
  state,
  country,
  date,
  lastUpdatedTime,
  favorite,
  onToggleFavorite,
}: {
  name: string;
  state: string | undefined;
  country: string | undefined;
  date: string;
  lastUpdatedTime: string;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  return (
    <div className="col-span-1 md:col-span-4 text-center md:text-left">
      <p className="text-xs text-base-content/70">{date}</p>
      <div className="flex items-center justify-center md:justify-start gap-2 mt-1">
        <h2 className="text-2xl font-semibold tracking-tight text-base-content sm:text-3xl">
          {name}
        </h2>
        <button
          onClick={onToggleFavorite}
          aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={favorite}
          title={favorite ? "Remove favorite" : "Add favorite"}
          className={`btn btn-circle btn-sm btn-ghost ${favorite ? "text-primary" : ""}`}
        >
          <Star
            size={16}
            fill={favorite ? "currentColor" : "none"}
            strokeWidth={favorite ? 1.5 : 1.8}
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
  );
}

function HeroIcon({
  imageSrc,
  imageDescription,
  temperature,
  todayRange,
  units,
}: {
  imageSrc: string;
  imageDescription: string;
  temperature: number | undefined;
  todayRange: string | null;
  units: UnitSystem;
}) {
  return (
    <div className="col-span-1 md:col-span-4 flex flex-col items-center text-center">
      <img className="size-28 sm:size-32" src={imageSrc} alt="" />
      <p className="mb-2 text-sm text-base-content/70">{imageDescription}</p>
      <p className="text-base-content w-full text-center text-4xl font-bold whitespace-nowrap tabular-nums sm:text-5xl">
        <span key={`${temperature}-${units}`}>
          {temperature == null
            ? "--"
            : `${Math.round(convertTemp(temperature, units) ?? 0)}${tempUnit(units)}`}
        </span>
      </p>
      {todayRange ? (
        <p className="text-base-content/70 mt-2 w-full text-center font-mono text-xs tabular-nums">
          <span key={todayRange}>{todayRange}</span>
        </p>
      ) : null}
    </div>
  );
}

function HeroStats({
  apparentTemperature,
  relativeHumidity,
  windSpeed,
  windDirDegrees,
  visibilityText,
  uvIndex,
  uvImageSrc,
  units,
}: {
  apparentTemperature: number | undefined;
  relativeHumidity: number | undefined;
  windSpeed: number | undefined;
  windDirDegrees: number | undefined;
  visibilityText: string;
  uvIndex: number | undefined;
  uvImageSrc: string | undefined;
  units: UnitSystem;
}) {
  const tempText = (value: number | undefined) =>
    value == null
      ? "--"
      : `${Math.round(convertTemp(value, units) ?? 0)}${tempUnit(units)}`;
  const windValue = convertWindSpeed(windSpeed, units);

  return (
    <div className="col-span-1 md:col-span-4">
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <StatTile
          icon={
            <img
              className="size-8"
              src="/thermometer-celsius.svg"
              alt=""
            />
          }
          value={tempText(apparentTemperature)}
          label="Feels like"
        />
        <StatTile
          icon={<img className="size-8" src="/humidity.svg" alt="" />}
          value={relativeHumidity != null ? `${relativeHumidity}%` : "--"}
          label="Humidity"
        />
        <StatTile
          icon={<img className="size-8" src="/wind.svg" alt="" />}
          value={windValue != null ? windValue : "--"}
          label={speedUnit(units)}
        />
        <StatTile
          icon={
            <img className="size-8" src="/compass.svg" alt="" />
          }
          value={
            windDirDegrees != null
              ? `${getWindDirection(windDirDegrees)} ${windDirDegrees}°`
              : "--"
          }
          label="Wind Dir."
        />
        <StatTile
          icon={
            <Eye className="size-7 text-base-content" strokeWidth={1.5} />
          }
          value={visibilityText}
          label="Visibility"
        />
        <StatTile
          icon={<img className="size-8" src={uvImageSrc} alt="" />}
          value={uvIndex?.toFixed(1) ?? "--"}
          label="UV Index"
        />
      </div>
    </div>
  );
}

/* ── Main component ──────────────────────────────────────────── */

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
  const favorite = isFav(location);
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
  } = weatherInfo ?? {};

  const timezone = location.timezone ?? "UTC";
  const visibilityText = formatVisibility(
    getClosestVisibility(hourlyData?.minutely15, timezone),
    units,
  );
  const weatherArt = getWeatherArt(isDay ?? 0, weatherCode ?? 0);
  const uvArt = getUvArt(uvIndex ?? 0);
  const weatherTone = getWeatherTone(weatherCode);

  const date = weatherInfo ? fmtDateLong(time!) : "";
  const lastUpdatedTime = weatherInfo ? fmtTimeFromISO(time!) : "";

  const todayIdx = getTodayIndex(dailyData?.daily?.time, timezone);
  const todayRange = getTodayRange(
    dailyData?.daily?.apparentTemperatureMax?.[todayIdx],
    dailyData?.daily?.apparentTemperatureMin?.[todayIdx],
    units,
  );

  const errorMessage =
    (error as Error | undefined)?.message || "Failed to load current weather.";

  // With no data there is no hero to show: render the error card alone so the
  // layout never paints placeholder numbers (0°C, NaN, undefined%) or claims a
  // condition. Stale data may stay on screen alongside an error banner.
  if (error && !data) {
    return (
      <div className="card bg-base-200 relative overflow-hidden border border-base-content/10">
        <div className="card-body items-center justify-center p-5 sm:p-6">
          <ErrorRetry
            message={errorMessage}
            onRetry={() => mutate?.()}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="card hero-sky relative overflow-hidden border border-base-content/10"
      data-condition={weatherTone}
      data-period={getHeroPeriod(isDay)}
    >
      {error ? (
        <div className="card-body p-5 sm:p-6">
          <ErrorRetry
            message={errorMessage}
            onRetry={() => mutate?.()}
          />
        </div>
      ) : null}
      {isLoading ? (
        <div className="card-body grid min-h-[594px] items-center gap-6 p-5 sm:p-6 md:min-h-[308px] md:grid-cols-12 lg:min-h-[276px]">
          <div className="col-span-1 flex flex-col items-center gap-2 md:col-span-4 md:items-start">
            <div className="skeleton h-3 w-28 rounded" />
            <div className="skeleton h-8 w-40 rounded" />
            <div className="skeleton h-3 w-24 rounded" />
            <div className="skeleton mt-2 h-3 w-32 rounded" />
          </div>
          <div className="col-span-1 flex flex-col items-center gap-3 md:col-span-4">
            <div className="skeleton size-24 rounded-full sm:size-28" />
            <div className="skeleton h-3 w-24 rounded" />
            <div className="skeleton h-12 w-24 rounded" />
            <div className="skeleton h-3 w-28 rounded" />
          </div>
          <div className="col-span-1 grid grid-cols-3 gap-2.5 sm:gap-3 md:col-span-4">
            {Array.from({ length: 6 }, (_, tile) => (
              <div key={tile} className="skeleton rounded-field h-24" />
            ))}
          </div>
        </div>
      ) : (
        <div className="card-body grid items-center gap-6 p-5 sm:p-6 md:grid-cols-12">
          <HeroIdentity
            name={name}
            state={state}
            country={country}
            date={date}
            lastUpdatedTime={lastUpdatedTime}
            favorite={favorite}
            onToggleFavorite={() => toggle(location)}
          />
          <HeroIcon
            imageSrc={weatherArt.imageSrc ?? ""}
            imageDescription={weatherArt.description ?? ""}
            temperature={temperature}
            todayRange={todayRange}
            units={units}
          />
          <HeroStats
            apparentTemperature={apparentTemperature}
            relativeHumidity={relativeHumidity}
            windSpeed={windSpeed}
            windDirDegrees={windDirDegrees}
            visibilityText={visibilityText}
            uvIndex={uvIndex}
            uvImageSrc={uvArt?.imageSrc}
            units={units}
          />
        </div>
      )}
    </div>
  );
}
