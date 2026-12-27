import { LocationContext } from "@/context/LocationContext";
import useAQI from "@/hooks/weather/useAQI";
import { useContext, useMemo } from "react";
import {
  getNaqiCategoryStyle,
  getEuAqiCategory,
  getUsAqiCategory,
} from "@/utils/maps/aqiMap";
import { cn } from "@/utils/cn";
import { ResultType } from "@/schema/location";
import ErrorRetry from "@/components/ErrorRetry";
import useRecharts from "@/hooks/useRecharts";
import { fmtTimeFromISO, parseAsUTC, getNowAsUTC } from "@/utils/formatters";
import { chartPalette } from "@/utils/chartPalette";
import type { NAQIResult, PollutantResult } from "@/types/naqi";

type AqiCategoryStyle = ReturnType<typeof getNaqiCategoryStyle>;
type AqiCategory = { label: string; textColor: string };
type AqiTrendPoint = {
  ts: number;
  time: string;
  eu: number | null;
  us: number | null;
};

function AqiIndex({
  label,
  value,
  caption,
  valueClass,
}: {
  label: string;
  value: number | null;
  caption: string | undefined;
  valueClass: string | undefined;
}) {
  return (
    <div className="flex flex-col items-center py-4">
      <p className="text-base-content/60 mb-1 text-xs font-medium tracking-wider uppercase">
        {label}
      </p>
      {value != null && caption ? (
        <>
          <p className={cn("font-mono text-3xl font-bold", valueClass)}>
            {value}
          </p>
          <p className={cn("mt-0.5 text-xs font-medium", valueClass)}>
            {caption}
          </p>
        </>
      ) : (
        <p className="text-base-content/60 font-mono text-2xl">{"--"}</p>
      )}
    </div>
  );
}

function AqiIndexRow({
  data,
  euAqi,
  euCategory,
  usAqi,
  usCategory,
  categoryStyle,
}: {
  data: NAQIResult;
  euAqi: number | null;
  euCategory: AqiCategory | null;
  usAqi: number | null;
  usCategory: AqiCategory | null;
  categoryStyle: AqiCategoryStyle;
}) {
  return (
    <div className="grid grid-cols-3 divide-x divide-base-content/10">
      <AqiIndex
        label="NAQI"
        value={data.aqi}
        caption={data.category}
        valueClass={categoryStyle.textColor}
      />
      <AqiIndex
        label="EU AQI"
        value={euAqi}
        caption={euCategory?.label}
        valueClass={euCategory?.textColor}
      />
      <AqiIndex
        label="US AQI"
        value={usAqi}
        caption={usCategory?.label}
        valueClass={usCategory?.textColor}
      />
    </div>
  );
}

function PollutantBadge({ pollutant }: { pollutant: PollutantResult }) {
  const style = getNaqiCategoryStyle(pollutant.category);
  return (
    <span
      className={cn(
        "badge badge-sm border text-xs",
        style.bgColor,
        style.borderColor,
        style.textColor,
      )}
    >
      {pollutant.category}
    </span>
  );
}

function PollutantList({ pollutants }: { pollutants: PollutantResult[] }) {
  return (
    <>
      <dl
        className="divide-base-content/10 divide-y sm:hidden"
        aria-label="Air quality pollutants"
      >
        {pollutants.map((p) => {
          const pStyle = getNaqiCategoryStyle(p.category);
          return (
            <div key={p.label} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-base-content text-sm font-medium">
                  {p.label}
                </dt>
                <dd>
                  <PollutantBadge pollutant={p} />
                </dd>
              </div>
              <dd className="mt-1 flex items-baseline justify-between gap-3">
                <span
                  className={cn(
                    "font-mono text-sm font-semibold",
                    pStyle.textColor,
                  )}
                >
                  {`${p.concentration} ${p.unit}`}
                </span>
                <span className="text-base-content/60 shrink-0 text-xs">
                  Sub-index{" "}
                  <span className="text-base-content/80 font-mono">
                    {p.subIndex}
                  </span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="hidden overflow-x-auto sm:block">
        <table
          className="table-zebra table-sm table w-full"
          aria-label="Air quality pollutants"
        >
          <thead>
            <tr className="text-base-content/60 text-xs">
              <th scope="col" className="font-medium">
                Pollutant
              </th>
              <th
                scope="col"
                className="text-center font-medium whitespace-nowrap"
              >
                Conc.
              </th>
              <th
                scope="col"
                className="text-center font-medium whitespace-nowrap"
              >
                Sub-index
              </th>
              <th scope="col" className="text-right font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {pollutants.map((p) => {
              const pStyle = getNaqiCategoryStyle(p.category);
              return (
                <tr key={p.label}>
                  <th
                    scope="row"
                    className="text-base-content/80 text-sm font-normal"
                  >
                    {p.label}
                    <span className="text-base-content/60 ml-1 text-xs">
                      {p.unit}
                    </span>
                  </th>
                  <td
                    className={cn(
                      "text-center font-mono text-sm whitespace-nowrap",
                      pStyle.textColor,
                    )}
                  >
                    {p.concentration}
                  </td>
                  <td className="text-base-content/60 text-center font-mono text-sm whitespace-nowrap">
                    {p.subIndex}
                  </td>
                  <td className="text-right">
                    <PollutantBadge pollutant={p} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function AqiTrendChart({
  sparkline,
  aqi,
  palette,
}: {
  sparkline: AqiTrendPoint[];
  aqi: number;
  palette: ReturnType<typeof chartPalette>;
}) {
  const recharts = useRecharts();

  const chart = recharts
    ? (() => {
        const {
          ResponsiveContainer,
          AreaChart,
          Area,
          XAxis,
          YAxis,
          Tooltip,
          ReferenceLine,
        } = recharts;
        return (
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 320, height: 90 }}
          >
            <AreaChart data={sparkline} margin={{ top: 4, right: 6, left: 6, bottom: 0 }}>
              <defs>
                <linearGradient id="aqiGradEU" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.seriesA} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={palette.seriesA} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="aqiGradUS" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.seriesB} stopOpacity={0.30} />
                  <stop offset="95%" stopColor={palette.seriesB} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="ts" type="number" domain={["dataMin","dataMax"]} hide />
              <YAxis hide domain={[0, "dataMax + 2"]} />
                <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0]!.payload as AqiTrendPoint;
                  return (
                    <div className="bg-base-300 border border-base-content/10 rounded-lg px-2 py-1 text-xs shadow">
                      <p className="text-base-content/60">{fmtTimeFromISO(p.time)}</p>
                      <p className="font-mono font-semibold text-primary">EU {p.eu ?? "--"}</p>
                      <p className="font-mono font-semibold text-warning">US {p.us ?? "--"}</p>
                    </div>
                  );
                }}
              />
              <ReferenceLine y={aqi} stroke={palette.seriesA} strokeOpacity={0.5} strokeDasharray="6 4" strokeWidth={1} />
              <Area type="monotone" dataKey="eu" stroke={palette.seriesA} strokeWidth={1.5} fill="url(#aqiGradEU)" dot={false} connectNulls isAnimationActive={false} />
              <Area type="monotone" dataKey="us" stroke={palette.seriesB} strokeWidth={1.5} fill="url(#aqiGradUS)" dot={false} connectNulls isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        );
      })()
    : null;

  return (
    <div className="mt-6">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-base-content/60 text-xs font-medium tracking-wider whitespace-nowrap uppercase">
          AQI trend · 48h
        </p>
        <span className="flex items-center gap-1 text-xs whitespace-nowrap">
          <span className="bg-primary h-2 w-2 rounded-full" /> EU
        </span>
        <span className="flex items-center gap-1 text-xs whitespace-nowrap">
          <span className="bg-warning h-2 w-2 rounded-full" /> US
        </span>
        <span className="text-base-content/60 flex items-center gap-1 text-xs whitespace-nowrap">
          <span className="border-primary/60 h-0.5 w-3 border-t border-dashed" />{" "}
          NAQI {aqi}
        </span>
      </div>
      <div
        className="h-[90px] w-full"
        role="img"
        aria-label={`Air quality trend over 48 hours; current NAQI ${aqi}`}
      >
        {chart}
      </div>
    </div>
  );
}

export default function AirQuality() {
  const { location } = useContext(LocationContext) as unknown as {
    location: ResultType;
  };
  const { data, raw, isLoading, error, mutate } = useAQI(
    location.latitude,
    location.longitude,
  );
  const palette = chartPalette();

  const categoryStyle = data
    ? getNaqiCategoryStyle(data.category)
    : getNaqiCategoryStyle("");

  const pollutantList = data ? Object.values(data.pollutants) : [];

  const euAqi = data?.europeanAqi ?? null;
  const usAqi = data?.usAqi ?? null;
  const euCategory = euAqi != null ? getEuAqiCategory(euAqi) : null;
  const usCategory = usAqi != null ? getUsAqiCategory(usAqi) : null;

  const sparkline = useMemo(() => {
    if (!raw?.hourly?.time) return [];
    const nowMs = getNowAsUTC(raw.timezone ?? "UTC");
    const startMs = nowMs - 24 * 3600000;
    const endMs = nowMs + 24 * 3600000;
    const pts: AqiTrendPoint[] = [];
    for (let i = 0; i < raw.hourly.time.length; i++) {
      const ms = parseAsUTC(raw.hourly.time[i]!).getTime();
      if (ms < startMs || ms > endMs) continue;
      const eu = raw.hourly.europeanAqi[i] ?? null;
      const us = raw.hourly.usAqi[i] ?? null;
      if (eu == null && us == null) continue;
      pts.push({ ts: ms, time: raw.hourly.time[i]!, eu, us });
    }
    return pts;
  }, [raw]);

  return (
    <div className="card relative h-full border border-base-content/10 bg-base-200">
      {error && (
        <div className="card-body p-5">
          <ErrorRetry message={(error as Error).message || "Failed to load air quality."} onRetry={() => mutate?.()} />
        </div>
      )}

      {isLoading && (
        <div className="card-body min-h-[796.5px] p-5 md:min-h-[655.5px] lg:min-h-[492px]">
          <div className="mb-4 flex items-baseline justify-between">
            <div className="skeleton h-7 w-32 rounded" />
            <div className="skeleton h-4 w-20 rounded" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 divide-x divide-base-content/10">
                {Array.from({ length: 3 }, (_, index) => (
                  <div key={index} className="flex flex-col items-center py-4">
                    <div className="skeleton mb-1 h-4 w-12 rounded" />
                    <div className="skeleton h-9 w-14 rounded" />
                    <div className="skeleton mt-0.5 h-4 w-16 rounded" />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="skeleton h-4 w-36 rounded" />
                <div className="skeleton h-[17.5px] w-20 rounded-full" />
              </div>
            </div>
            <div>
              <dl
                className="divide-base-content/10 divide-y sm:hidden"
                aria-hidden="true"
              >
                {Array.from({ length: 6 }, (_, row) => (
                  <div key={row} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="skeleton h-[21px] w-20 rounded" />
                      <div className="skeleton h-[17.5px] w-16 rounded-full" />
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <div className="skeleton h-5 w-24 rounded" />
                      <div className="skeleton h-4 w-20 rounded" />
                    </div>
                  </div>
                ))}
              </dl>
              <div className="hidden overflow-x-auto sm:block" aria-hidden="true">
                <table className="table-zebra table-sm table w-full">
                  <thead>
                    <tr className="text-base-content/60 h-[32.5px] border-base-content/10 border-b text-xs">
                      <th className="font-medium">
                        <div className="skeleton h-4 w-20 rounded" />
                      </th>
                      <th className="text-center font-medium">
                        <div className="skeleton mx-auto h-4 w-10 rounded" />
                      </th>
                      <th className="text-center font-medium">
                        <div className="skeleton mx-auto h-4 w-14 rounded" />
                      </th>
                      <th className="text-right font-medium">
                        <div className="skeleton ml-auto h-4 w-12 rounded" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 6 }, (_, row) => (
                      <tr
                        key={row}
                        className={`border-base-content/5 border-t ${
                          row === 5 ? "h-[36.5px]" : "h-[37px]"
                        }`}
                      >
                        <th scope="row" className="font-normal">
                          <div className="skeleton h-5 w-24 rounded" />
                        </th>
                        <td className="text-center">
                          <div className="skeleton mx-auto h-5 w-12 rounded" />
                        </td>
                        <td className="text-center">
                          <div className="skeleton mx-auto h-5 w-10 rounded" />
                        </td>
                        <td className="text-right">
                          <div className="skeleton ml-auto h-[17.5px] w-20 rounded-full" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="mt-6">
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="skeleton h-4 w-28 rounded" />
              <div className="skeleton h-4 w-10 rounded" />
              <div className="skeleton h-4 w-10 rounded" />
            </div>
            <div className="skeleton h-[90px] w-full rounded-field" />
          </div>
        </div>
      )}

      {data && (
        <div className="card-body p-5">
          {/* Header */}
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-base-content text-lg font-semibold">
              Air Quality
            </h3>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn("status", categoryStyle.dotColor)}
              ></span>
              <span className="text-base-content/60 text-xs">NAQI · LIVE</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <AqiIndexRow
                data={data}
                euAqi={euAqi}
                euCategory={euCategory}
                usAqi={usAqi}
                usCategory={usCategory}
                categoryStyle={categoryStyle}
              />

              {/* Prominent pollutant */}
              {data.prominentPollutant && (
                <div className="flex items-center gap-1.5">
                  <span className="text-base-content/60 text-xs">
                    Prominent pollutant:
                  </span>
                  <span
                    className={cn(
                      "badge badge-sm border font-medium",
                      categoryStyle.bgColor,
                      categoryStyle.borderColor,
                      categoryStyle.textColor,
                    )}
                  >
                    {data.prominentPollutant}
                  </span>
                </div>
              )}
            </div>

            {/* Pollutants: definition list on mobile, table on wider screens */}
            <div>
              <PollutantList pollutants={pollutantList} />
            </div>
          </div>

          {/* AQI trend — 24h EU + US with NAQI reference */}
          {sparkline.length > 1 ? (
            <AqiTrendChart
              sparkline={sparkline}
              aqi={data.aqi}
              palette={palette}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
