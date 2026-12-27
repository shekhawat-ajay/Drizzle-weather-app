import useDailyForecast from "@/hooks/weather/useDailyForecast";
import { useContext, useMemo } from "react";
import { LocationContext } from "@/context/LocationContext";
import { weatherImageMap } from "@/utils/maps/weatherImageMap";
import { getWeatherTone, weatherToneLine } from "@/utils/maps/weatherToneMap";
import { ResultType } from "@/schema/location";
import { useUnits } from "@/context/UnitsContext";
import {
  convertTemp,
  convertWindSpeed,
  speedUnit,
  convertPrecipitation,
  precipUnit,
  tempUnit,
} from "@/utils/unitConversions";
import {
  fmtDateShortFromISO,
  fmtWeekdayFromISO,
  getDateOnlyFromISO,
} from "@/utils/formatters";
import { cn } from "@/utils/cn";
import ErrorRetry from "@/components/ErrorRetry";

export default function WeeklyForecast() {
  const { location } = useContext(LocationContext) as unknown as {
    location: ResultType;
  };
  const { units } = useUnits();
  const { data, isLoading, error, mutate } = useDailyForecast(
    location.latitude,
    location.longitude,
  );

  const {
    time,
    weatherCode: weatherCode,
    apparentTemperatureMax: maxTemperature,
    apparentTemperatureMin: minTemperature,
    precipitationProbabilityMax: precipitationProbability,
    precipitationSum,
    windSpeed10mMax: windSpeed,
  } = data?.daily || {};

  // ── Helpers ───────────────────────────────────────────────

  // Intl constructors are expensive; keep one per timezone and format the
  // current date on each render so the value still rolls over at midnight.
  const tz = location.timezone ?? "UTC";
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

  const getWeekDay = (someDay: string) => {
    const dateStr = getDateOnlyFromISO(someDay);

    const todayDate = new Date(todayStr + "T00:00:00Z");
    const someDate = new Date(dateStr + "T00:00:00Z");
    const msInDay = 24 * 60 * 60 * 1000;
    const dateDifference =
      (someDate.getTime() - todayDate.getTime()) / msInDay;

    if (dateDifference === 0) return "Today";
    if (dateDifference === -1) return "Yesterday";
    if (dateDifference === 1) return "Tomorrow";

    return fmtWeekdayFromISO(someDay);
  };

  const getWeatherImage = (weatherCode: number) => {
    const imageCode = `${weatherCode}d`;

    const image = weatherImageMap[imageCode];
    return image;
  };

  return (
    <div className="card relative border border-base-content/10 bg-base-200">
      {error && (
        <div className="card-body p-5">
          <ErrorRetry message={(error as Error).message || "Failed to load weekly forecast."} onRetry={() => mutate?.()} />
        </div>
      )}

      {isLoading && (
        <div className="card-body min-h-[348px] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="skeleton h-7 w-40 rounded" />
            <div className="skeleton hidden h-4 w-16 rounded sm:block" />
          </div>
          <div
            className="scrollbar-thin flex snap-x snap-mandatory gap-3 overflow-x-auto px-2 pb-4 pt-2 scroll-pb-2"
            style={{ scrollbarGutter: "stable" as const }}
          >
            {Array.from({ length: 8 }, (_, day) => (
              <div key={day} className="skeleton h-[232px] min-w-[140px] shrink-0 rounded-field" />
            ))}
          </div>
        </div>
      )}

      {data && (
        <div className="card-body p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base-content text-lg font-semibold">
              14-Day Forecast
            </h3>
            <span className="text-base-content/60 hidden sm:inline text-xs">← scroll →</span>
          </div>

          <div className="scrollbar-thin flex snap-x snap-mandatory gap-3 overflow-x-auto pb-4 pt-2 px-2 scroll-pb-2"
               style={{ scrollbarGutter: "stable" as const }}>
            <span className="sr-only">Scroll horizontally to see 14 days</span>
            {time?.map((date: string, index: number) => {
              const weather = getWeatherImage(weatherCode?.[index] ?? 0);
              const dayLabel = getWeekDay(date);

              // Focus: Today is primary, future days secondary, yesterday de-emphasized
              let focusClasses = "";
              if (dayLabel === "Today") {
                focusClasses =
                  "bg-primary/10 border-primary/40 ring-1 ring-primary/30 shadow-md z-10 opacity-100";
              } else if (dayLabel === "Yesterday") {
                focusClasses =
                  "bg-base-300/40 border-base-content/5 border-dashed text-base-content/60";
              } else if (dayLabel === "Tomorrow") {
                focusClasses = "bg-base-300 border-base-content/10 opacity-100";
              } else {
                focusClasses = "bg-base-200 border-base-content/10 opacity-100 hover:bg-base-100";
              }

              return (
                <div
                  key={date}
                  className={cn(
                    "relative flex min-w-[140px] flex-shrink-0 snap-start flex-col items-center overflow-hidden rounded-field border px-4 py-4 transition-colors duration-150",
                    focusClasses
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-0 top-0 h-0.5",
                      // A daily card covers the whole day, so it always takes the day accent.
                      weatherToneLine(
                        getWeatherTone(weatherCode?.[index] ?? 0),
                        true
                      ),
                      dayLabel === "Yesterday" && "opacity-40"
                    )}
                  />
                  <p className="text-base-content/60 text-xs">
                    {fmtDateShortFromISO(date)}
                  </p>
                  <p
                    className={cn(
                      "text-sm",
                      dayLabel === "Today"
                        ? "font-bold text-primary"
                        : "font-medium"
                    )}
                  >
                    {dayLabel}
                  </p>
                  <img
                    className="my-2 size-10"
                    src={weather?.imageSrc}
                    alt={weather?.description}
                  />
                  <p className="text-base-content/60 text-xs">
                    {weather?.description}
                  </p>

                  {/* Temperature */}
                  <p className="mt-1 w-full text-center font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                    {Math.round(
                      convertTemp(maxTemperature?.[index], units) ?? 0
                    )}
                    {tempUnit(units)} /{" "}
                    {Math.round(
                      convertTemp(minTemperature?.[index], units) ?? 0
                    )}
                    {tempUnit(units)}
                  </p>

                  {/* Rain & Precipitation */}
                  <div className="mt-3 flex items-center justify-center gap-1">
                    <img
                      className="size-4"
                      src="/rain-probability.svg"
                      alt=""
                    />
                    <span className="w-8 text-left font-mono text-xs tabular-nums">
                      {precipitationProbability?.[index]}%
                    </span>
                    <span className="text-base-content/60 text-xs">Rain</span>
                  </div>
                  {(precipitationSum?.[index] ?? 0) > 0 && (
                    <div className="mt-0.5 flex items-center justify-center gap-1">
                      <img
                        className="size-4"
                        src="/raindrop-measure.svg"
                        alt="precipitation"
                      />
                      <span className="w-[4.75rem] text-left font-mono text-xs tabular-nums">
                        {convertPrecipitation(precipitationSum?.[index], units)}{" "}
                        {precipUnit(units)}
                      </span>
                    </div>
                  )}

                  {/* Wind */}
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <img className="size-4" src="/wind.svg" alt="wind" />
                    <span className="w-[4.75rem] text-left font-mono text-xs tabular-nums">
                      {convertWindSpeed(windSpeed?.[index], units)}{" "}
                      {speedUnit(units)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
