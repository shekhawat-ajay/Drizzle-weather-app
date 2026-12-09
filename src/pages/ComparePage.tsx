import { useSearchParams, Link } from "react-router";
import { ArrowLeft } from "lucide-react";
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

function CompareCard({ loc }: { loc: ResultType }) {
  const { units } = useUnits();
  const { data } = useCurrentWeather(loc.latitude, loc.longitude);
  const { data: daily } = useDailyForecast(loc.latitude, loc.longitude);
  const w = data?.current;
  const img = w ? weatherImageMap[`${w.weatherCode}${w.isDay ? "d" : "n"}`] : null;

  const tz = loc.timezone ?? "UTC";
  const todayIdx = getTodayIndex(daily?.daily?.time, tz);
  const max = daily?.daily?.apparentTemperatureMax?.[todayIdx];
  const min = daily?.daily?.apparentTemperatureMin?.[todayIdx];
  const wind = convertWindSpeed(w?.windSpeed10M, units);

  const t = (value: number | undefined) =>
    value != null ? `${Math.round(convertTemp(value, units) ?? 0)}${tempUnit(units)}` : "--";

  const rows: { label: string; value: string }[] = [
    { label: "High", value: t(max) },
    { label: "Low", value: t(min) },
    {
      label: "Humidity",
      value: w?.relativeHumidity2M != null ? `${w.relativeHumidity2M}%` : "--",
    },
    {
      label: "Wind",
      value: wind != null ? `${wind} ${speedUnit(units)}` : "--",
    },
    {
      label: "UV index",
      value: w?.uvIndex != null ? w.uvIndex.toFixed(1) : "--",
    },
  ];

  return (
    <div className="card h-full border border-base-content/10 bg-base-200">
      <div className="card-body gap-0 p-5">
        <div>
          <h3 className="text-lg font-semibold">
            {loc.name}
            <span className="text-base-content/60 font-normal">
              {loc.admin1 ? `, ${loc.admin1}` : ""}
            </span>
          </h3>
          <p className="text-base-content/60 text-xs">{loc.country}</p>
        </div>

        <div className="mt-4 flex items-center gap-4">
          {img ? (
            <img
              src={img.imageSrc}
              alt={img.description}
              className="size-16"
              loading="lazy"
            />
          ) : (
            <div className="size-16" aria-hidden="true" />
          )}
          <div>
            <p className="text-4xl font-bold tabular-nums">
              {w ? Math.round(convertTemp(w.temperature2M, units) ?? 0) : "--"}
              {tempUnit(units)}
            </p>
            <p className="text-base-content/60 text-sm">
              {img?.description ?? "--"}
            </p>
          </div>
        </div>

        <dl className="mt-4 divide-y divide-base-content/5 border-t border-base-content/5">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-4 py-2"
            >
              <dt className="text-base-content/60 text-xs">{row.label}</dt>
              <dd className="font-mono text-sm tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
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

  if (favs.length < 2) {
    return (
      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body items-center p-8 text-center">
          <p className="text-base-content/60 text-sm">
            Add two favorites to compare their weather.
          </p>
          <Link to="/" className="btn btn-sm btn-primary mt-4 min-h-11">
            Back to Weather
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Compare</h2>
        <Link to="/" className="btn btn-ghost btn-sm min-h-11 gap-1.5">
          <ArrowLeft size={14} />
          Back
        </Link>
      </div>
      {selected.map((loc) => (
        <div key={loc.id} className="col-span-12 md:col-span-6">
          <CompareCard loc={loc} />
        </div>
      ))}
    </div>
  );
}
