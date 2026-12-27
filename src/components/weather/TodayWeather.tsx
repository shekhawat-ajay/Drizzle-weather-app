import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import useDailyForecast from "@/hooks/weather/useDailyForecast";
import { useContext, useMemo } from "react";
import { LocationContext } from "@/context/LocationContext";
import { uvIndexImageMap } from "@/utils/maps/uvIndexImageMap";
import { getWindDirection } from "@/utils/maps/getWindDirection";
import { ResultType } from "@/schema/location";
import { useUnits } from "@/context/UnitsContext";
import { convertTemp, convertPrecipitation, precipUnit, tempUnit } from "@/utils/unitConversions";
import { fmtTimeFromISO } from "@/utils/formatters";
import ErrorRetry from "@/components/ErrorRetry";
import getTodayIndex from "@/utils/weather/getTodayIndex";

interface HourlyCloudCover {
  time: string[];
  cloudCover: number[];
}

function getCloudCoverDisplay(
  hourly: HourlyCloudCover | undefined,
  todayStr: string,
): string {
  if (!hourly?.time || !hourly.cloudCover) return "--%";

  let min = 100;
  let max = 0;
  let count = 0;
  for (let i = 0; i < hourly.time.length; i++) {
    if (hourly.time[i]?.startsWith(todayStr)) {
      min = Math.min(min, hourly.cloudCover[i]!);
      max = Math.max(max, hourly.cloudCover[i]!);
      count++;
    }
  }

  return count > 0 ? `${min}% - ${max}%` : "--%";
}

function formatSunshine(seconds: number | undefined): string {
  if (seconds == null) return "--";

  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function getUvImage(uv: number) {
  const floorUv = Math.floor(uv);
  if (floorUv < 1) return uvIndexImageMap[1];
  if (floorUv > 11) return uvIndexImageMap[11];
  return uvIndexImageMap[floorUv];
}

function getUvLevel(uv: number): { label: string; colorClass: string } {
  if (uv < 3) return { label: "Low", colorClass: "text-uv-low" };
  if (uv < 6) return { label: "Moderate", colorClass: "text-uv-moderate" };
  if (uv < 8) return { label: "High", colorClass: "text-uv-high" };
  if (uv < 11) return { label: "Very High", colorClass: "text-uv-very-high" };
  return { label: "Extreme", colorClass: "text-uv-extreme" };
}

export default function TodaysForecast() {
  const { location } = useContext(LocationContext) as unknown as {
    location: ResultType;
  };
  const { units } = useUnits();
  const { data, isLoading, error, mutate } = useDailyForecast(
    location.latitude,
    location.longitude,
  );
  const { data: hourlyData } = useHourlyForecast(
    location.latitude,
    location.longitude,
  );

  const {
    apparentTemperatureMax: maxTemperature,
    apparentTemperatureMin: minTemperature,
    sunrise,
    sunset,
    uvIndexMax: uvIndex,
    windDirection10mDominant: windDirectionDegree,
    precipitationSum: precipitationSum,
    precipitationProbabilityMax: precipitationProbability,
    sunshineDuration,
  } = data?.daily || {};

  // Resolve today index in location timezone (not hardcoded [1])
  const tz = location.timezone ?? "UTC";
  // Intl constructors are expensive; keep one per timezone and format the
  // current date on each render so the value still rolls over at midnight.
  const todayFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
    [tz],
  );
  const todayStr = todayFormatter.format(new Date());
  const todayIdx = getTodayIndex(data?.daily?.time, tz);

  // Find min/max cloud cover for today
  const cloudCoverDisplay = getCloudCoverDisplay(hourlyData?.hourly, todayStr);
  const sunshineFormatted = formatSunshine(sunshineDuration?.[todayIdx]);

  const sunriseTime = fmtTimeFromISO(sunrise?.[todayIdx] ?? "");
  const sunsetTime = fmtTimeFromISO(sunset?.[todayIdx] ?? "");
  const { imageSrc: uvIndexImage } = getUvImage(uvIndex?.[todayIdx] ?? 0) || {};
  const uvLevel = getUvLevel(uvIndex?.[todayIdx] ?? 0);

  const windDirection = getWindDirection(windDirectionDegree?.[todayIdx] ?? 0);

  return (
    <div className="card relative h-full border border-base-content/10 bg-base-200">
      {error && (
        <div className="card-body p-5">
          <ErrorRetry message={(error as Error).message || "Failed to load today's forecast."} onRetry={() => mutate?.()} />
        </div>
      )}

      {isLoading && (
        <div className="card-body min-h-[632px] p-5 md:min-h-[234px]">
          <div className="mb-4 flex items-baseline justify-between">
            <div className="skeleton h-7 w-40 rounded" />
            <div className="skeleton h-5 w-24 rounded" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {Array.from({ length: 8 }, (_, tile) => (
              <div key={tile} className="skeleton h-[126px] rounded-lg md:h-[142px]" />
            ))}
          </div>
        </div>
      )}

      {data && (
        <div className="card-body p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-base-content text-lg font-semibold">
              Today&apos;s Forecast
            </h3>
            <span className="text-base-content/70 w-32 shrink-0 text-right font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
              {Math.round(convertTemp(maxTemperature?.[todayIdx], units) ?? 0)}{tempUnit(units)} / {Math.round(convertTemp(minTemperature?.[todayIdx], units) ?? 0)}{tempUnit(units)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {/* Precipitation */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img
                className="size-10"
                src="/raindrop-measure.svg"
                alt=""
              />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {convertPrecipitation(precipitationSum?.[todayIdx], units)} {precipUnit(units)}
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Precipitation</p>
            </div>

            {/* Rain Probability */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img
                className="size-10"
                src="/rain-probability.svg"
                alt=""
              />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {precipitationProbability?.[todayIdx]}%
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Rain chance</p>
            </div>

            {/* UV Index */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img
                className="size-10"
                src={uvIndexImage}
                alt=""
              />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  <span className={uvLevel.colorClass}>{uvIndex?.[todayIdx]?.toFixed(1)}</span>
                  <span className="text-base-content/60 ml-1">/ 11</span>
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">UV Index</p>
            </div>

            {/* Cloud Cover */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img
                className="size-10"
                src="/cloud-up.svg"
                alt=""
              />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {cloudCoverDisplay}
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Cloud Cover</p>
            </div>

            {/* Sunshine Duration */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img className="size-10" src="/sunshine-duration.svg" alt="" />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {sunshineFormatted}
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Sunshine</p>
            </div>

            {/* Wind Direction */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img
                className="size-10"
                src="/compass.svg"
                alt=""
              />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {windDirection} {windDirectionDegree?.[todayIdx]}°
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Wind Dir.</p>
            </div>

            {/* Sunrise */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img className="size-10" src="/sunrise.svg" alt="" />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {sunriseTime}
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Sunrise</p>
            </div>

            {/* Sunset */}
            <div className="border-base-content/5 bg-base-300 flex h-full flex-col items-center rounded-lg border px-3 py-4 text-center">
              <img className="size-10" src="/sunset.svg" alt="" />
              <div className="flex w-full flex-1 flex-col items-center justify-center">
                <p className="mt-2 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                  {sunsetTime}
                </p>
              </div>
              <p className="text-base-content/60 mt-2 text-xs">Sunset</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
