import { useSearchParams, Link } from "react-router";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import useFavorites from "@/hooks/useFavorites";
import useCurrentWeather from "@/hooks/weather/useCurrentWeather";
import useDailyForecast from "@/hooks/weather/useDailyForecast";
import { weatherImageMap } from "@/utils/maps/weatherImageMap";
import { useUnits } from "@/context/UnitsContext";
import {
  convertTemp,
  convertWindSpeed,
  speedUnit,
  tempUnit,
} from "@/utils/unitConversions";
import getTodayIndex from "@/utils/weather/getTodayIndex";
import type { ResultType } from "@/schema/location";

const ROW_LABELS = ["High", "Low", "Humidity", "Wind", "UV index"] as const;

interface CompareValue {
  value: string | undefined;
  loading: boolean;
}

function useCompareLocation(loc: ResultType) {
  const { units } = useUnits();
  const current = useCurrentWeather(loc.latitude, loc.longitude);
  const daily = useDailyForecast(loc.latitude, loc.longitude);

  const w = current.data?.current;
  const d = daily.data?.daily;
  const tz = loc.timezone ?? "UTC";
  const todayIdx = getTodayIndex(d?.time, tz);
  const img = w ? weatherImageMap[`${w.weatherCode}${w.isDay ? "d" : "n"}`] : null;

  const temp = (value: number | undefined) =>
    value != null
      ? `${Math.round(convertTemp(value, units) ?? 0)}${tempUnit(units)}`
      : undefined;
  const wind = convertWindSpeed(w?.windSpeed10M, units);

  const currentLoading = current.isLoading && !current.data;
  const dailyLoading = daily.isLoading && !daily.data;

  const temperature = w
    ? `${Math.round(convertTemp(w.temperature2M, units) ?? 0)}${tempUnit(units)}`
    : undefined;

  const values: CompareValue[] = [
    {
      value: temp(d?.apparentTemperatureMax?.[todayIdx]),
      loading: dailyLoading,
    },
    {
      value: temp(d?.apparentTemperatureMin?.[todayIdx]),
      loading: dailyLoading,
    },
    {
      value:
        w?.relativeHumidity2M != null
          ? `${w.relativeHumidity2M}%`
          : undefined,
      loading: currentLoading,
    },
    {
      value: wind != null ? `${wind} ${speedUnit(units)}` : undefined,
      loading: currentLoading,
    },
    {
      value: w?.uvIndex != null ? w.uvIndex.toFixed(1) : undefined,
      loading: currentLoading,
    },
  ];

  const error = (current.error ?? daily.error) as Error | undefined;

  return {
    loc,
    img,
    temperature,
    values,
    loading: currentLoading || dailyLoading,
    error,
    retry: () => {
      void current.mutate?.();
      void daily.mutate?.();
    },
  };
}

function CompareTable({
  locations,
}: {
  locations: [ResultType, ResultType];
}) {
  const a = useCompareLocation(locations[0]);
  const b = useCompareLocation(locations[1]);
  const cols = [a, b] as const;

  const anyLoading = a.loading || b.loading;
  const anyError = cols.some((col) => Boolean(col.error));
  const anyMissing = cols.some((col) =>
    col.values.some((entry) => !entry.loading && entry.value === undefined),
  );
  const failedNames = cols
    .filter((col) => Boolean(col.error))
    .map((col) => col.loc.name)
    .join(" and ");

  const retryAll = () => {
    a.retry();
    b.retry();
  };

  return (
    <div
      className="card border-base-content/10 bg-base-200 border"
      aria-busy={anyLoading || undefined}
    >
      <div className="card-body gap-0 p-0">
        {anyError ? (
          // Keep the error state exactly as tall as the loaded table card so
          // failures (and retry -> skeleton -> error) never resize the page or
          // push the footer and table rows around.
          <div className="flex min-h-[317px] items-center justify-center p-4 sm:p-5">
            <div
              role="alert"
              className="alert alert-error alert-soft grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-items-stretch gap-3"
            >
              <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
              <p className="min-w-0 text-sm leading-snug">
                Couldn&apos;t load weather for {failedNames}. Check your
                connection and try again.
              </p>
              <button
                type="button"
                onClick={retryAll}
                className="btn btn-sm shrink-0"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
          <table className="table-sm table w-full table-fixed">
            <caption className="sr-only">
              Weather comparison for {a.loc.name} and {b.loc.name}
            </caption>
            <colgroup>
              <col className="w-24 sm:w-28" />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="border-base-content/10 border-b">
                <th
                  scope="col"
                  className="text-base-content/60 px-2 py-3 text-left align-bottom text-xs font-medium tracking-wider uppercase sm:px-3"
                >
                  <span className="sr-only">Measure</span>
                </th>
                {cols.map((col) => (
                  <th
                    key={col.loc.id}
                    scope="col"
                    className="text-base-content px-2 py-3 text-left align-top text-sm font-normal tracking-normal normal-case sm:px-3"
                  >
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="min-w-0">
                        <p className="text-base-content text-base leading-tight font-semibold">
                          {col.loc.name}
                        </p>
                        <p className="text-base-content/60 mt-0.5 text-xs leading-snug">
                          {col.loc.admin1
                            ? `${col.loc.admin1}, ${col.loc.country}`
                            : col.loc.country}
                        </p>
                      </div>

                      {col.loading ? (
                        <div className="flex flex-col gap-1.5" aria-hidden="true">
                          <div className="flex items-center gap-2">
                            <div className="skeleton size-10 shrink-0 rounded-full" />
                            <div className="skeleton h-8 w-16 rounded" />
                          </div>
                          <div className="skeleton h-[16.5px] w-16 rounded" />
                        </div>
                      ) : col.temperature != null ? (
                        <>
                          <div className="flex items-center gap-2">
                            {col.img ? (
                              <img
                                src={col.img.imageSrc}
                                alt=""
                                className="size-10 shrink-0"
                                loading="lazy"
                              />
                            ) : null}
                            <p className="text-base-content font-mono text-2xl font-semibold tabular-nums">
                              {col.temperature}
                            </p>
                          </div>
                          <p className="text-base-content/60 text-xs leading-snug">
                            {col.img?.description ?? "Current conditions"}
                          </p>
                        </>
                      ) : (
                        <p className="text-base-content/60 text-xs leading-snug">
                          {col.error ? "Unavailable" : "No current data"}
                        </p>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROW_LABELS.map((label, rowIndex) => (
                <tr
                  key={label}
                  className="border-base-content/5 border-t align-middle"
                >
                  <th
                    scope="row"
                    className="text-base-content/60 px-2 py-2 text-left align-middle text-xs font-normal whitespace-normal sm:px-3"
                  >
                    {label}
                  </th>
                  {cols.map((col) => {
                    const cell = col.values[rowIndex]!;
                    return (
                      <td
                        key={col.loc.id}
                        className="px-2 py-2 text-right align-middle font-mono text-sm tabular-nums sm:px-3"
                      >
                        {col.loading || cell.loading ? (
                          <div
                            className="skeleton ml-auto h-5 w-12 rounded"
                            aria-hidden="true"
                          />
                        ) : (
                          (cell.value ?? "--")
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
            </div>

            {anyMissing ? (
              <p className="text-base-content/60 px-3 py-2 text-xs leading-relaxed">
                Values shown as <span className="font-mono">--</span> were not
                reported for that location.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default function ComparePage() {
  const [params] = useSearchParams();
  const { favs } = useFavorites();

  let selected: ResultType[] = favs.slice(0, 2);
  const idsParam = params.get("ids");
  if (idsParam) {
    const ids = new Set(idsParam.split(",").map(Number));
    const matched = favs.filter((f) => ids.has(f.id)).slice(0, 2);
    if (matched.length === 2) selected = matched;
  }

  if (favs.length < 2 || selected.length < 2) {
    return (
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12">
          <div className="card border-base-content/10 bg-base-200 border">
            <div className="card-body items-center p-6 text-center sm:p-8">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Compare
              </h2>
              <p className="text-base-content/60 mt-1 max-w-md text-sm leading-relaxed">
                Add two favorites to compare their weather side by side.
              </p>
              <Link to="/" className="btn btn-primary mt-4">
                Back to Weather
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 flex items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Compare
        </h2>
        <Link to="/" className="btn btn-ghost btn-sm gap-1.5">
          <ArrowLeft size={14} />
          Back
        </Link>
      </div>
      <div className="col-span-12">
        <CompareTable
          locations={[selected[0]!, selected[1]!]}
        />
      </div>
    </div>
  );
}
