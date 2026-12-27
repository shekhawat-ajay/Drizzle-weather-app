import { Star, ExternalLink } from "lucide-react";
import useRecharts from "@/hooks/useRecharts";
import {
  useNightSkyData,
  type HourPoint,
  type NightSkyData,
} from "@/hooks/astronomy/useNightSkyData";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import SevenNightOutlook from "@/components/astronomy/SevenNightOutlook";
import {
  fmtDateShortFromISO,
  fmtTime,
  fmtTimeFromISO,
} from "@/utils/formatters";
import { alpha, chartPalette } from "@/utils/chartPalette";

// ── Cloud cover → sky condition SVG mapping ────────────────────

function getCloudSvg(cover: number, isDay: number): string {
  if (cover <= 25) return isDay ? "/clear-day.svg" : "/clear-night.svg";
  if (cover <= 70)
    return isDay ? "/partly-cloudy-day.svg" : "/partly-cloudy-night.svg";
  return isDay ? "/overcast-day.svg" : "/overcast-night.svg";
}

function getCloudLabel(cover: number): string {
  if (cover <= 10) return "Clear";
  if (cover <= 25) return "Mostly clear";
  if (cover <= 50) return "Partly cloudy";
  if (cover <= 70) return "Mostly cloudy";
  if (cover <= 90) return "Cloudy";
  return "Overcast";
}

function getScoreColor(score: number): string {
  if (score >= 60) return "text-primary";
  if (score >= 20) return "text-accent";
  return "text-base-content/60";
}

function lightPollutionHref(latitude: number, longitude: number): string {
  return `https://www.lightpollutionmap.info/#zoom=9&lat=${latitude}&lon=${longitude}&state=eyJiYXNlbWFwIjoiTGF5ZXJCaW5nUm9hZCIsIm92ZXJsYXkiOiJ3YTIwMTUiLCJmZWF0dXJlcyI6W10sIm92ZXJsYXljb2xvciI6ZmFsc2UsIm92ZXJsYXlvcGFjaXR5Ijo2MCwiZmVhdHVyZXNvcGFjaXR5Ijo2MH0=`;
}

interface WindowSummary {
  label: string;
  value: string;
  sub: string;
}

function windowSummary(data: NightSkyData): WindowSummary {
  if (data.isDaytime) {
    return {
      label: "Dark starts",
      value: data.startsAt ? fmtTime(data.startsAt, data.tz) : "--",
      sub: data.startsAtIsDusk
        ? "Astronomical dusk"
        : data.startsAt
          ? "Sunset; dark after astro dusk"
          : "Sun does not set today",
    };
  }
  if (data.bestWindow) {
    return {
      label: "Best window",
      value: fmtTimeFromISO(data.bestWindow.time),
      sub: `${fmtDateShortFromISO(data.bestWindow.time)} · ${data.bestWindow.score}/100 · ${data.bestWindow.label}`,
    };
  }
  return { label: "Best window", value: "--", sub: "No clear window tonight" };
}

// ── Tooltip ────────────────────────────────────────────────────

function CloudTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: HourPoint }[];
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="border-base-content/10 bg-base-300 rounded-box border px-3 py-2 shadow-lg text-left">
      <p className="text-base-content/60 text-xs mb-1">
        {fmtTimeFromISO(d.time)}
      </p>
      <p className="font-mono text-sm font-semibold">{d.cloudCover}%</p>
      <p className="text-base-content/60 text-xs">{getCloudLabel(d.cloudCover)}</p>
      <div className="flex gap-3 mt-1.5 text-xs text-base-content/60">
        <span>Low {d.cloudCoverLow}%</span>
        <span>Mid {d.cloudCoverMid}%</span>
        <span>High {d.cloudCoverHigh}%</span>
      </div>
      <p className={`text-xs font-semibold mt-1 ${getScoreColor(d.score)}`}>
        {d.label} ({d.score})
      </p>
    </div>
  );
}

// ── 24 h chart ─────────────────────────────────────────────────

function CloudChart({
  points,
  palette,
}: {
  points: HourPoint[];
  palette: ReturnType<typeof chartPalette>;
}) {
  const recharts = useRecharts();
  if (points.length === 0) return null;

  const cloudMin = points.reduce((min, p) => Math.min(min, p.cloudCover), 100);
  const cloudMax = points.reduce((max, p) => Math.max(max, p.cloudCover), 0);
  const scoreMin = points.reduce((min, p) => Math.min(min, p.score), 100);
  const scoreMax = points.reduce((max, p) => Math.max(max, p.score), 0);
  const firstCloud = points[0]?.cloudCover ?? 0;
  const lastCloud = points[points.length - 1]?.cloudCover ?? 0;
  const summary = `Cloud cover over 24 hours starts near ${firstCloud}% and ends near ${lastCloud}%, from ${cloudMin}% to ${cloudMax}%. Stargazing scores range ${scoreMin} to ${scoreMax} out of 100.`;

  return (
    <div className="h-[120px] w-full" role="img" aria-label={summary}>
      {recharts
        ? (() => {
            const {
              ResponsiveContainer,
              AreaChart,
              Area,
              XAxis,
              YAxis,
              Tooltip,
              CartesianGrid,
            } = recharts;
            return (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  accessibilityLayer={false}
                  data={points}
                  margin={{ top: 8, right: 10, left: 10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="cloudGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={palette.primary}
                        stopOpacity={0.4}
                      />
                      <stop
                        offset="95%"
                        stopColor={palette.primary}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke={alpha(palette.text, 8)}
                  />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    hide
                  />
                  <YAxis domain={[0, 100]} hide />
                  <Tooltip
                    content={(props) => (
                      <CloudTooltip
                        active={props.active ?? false}
                        payload={
                          (props.payload as
                            | { payload: HourPoint }[]
                            | undefined) ?? []
                        }
                      />
                    )}
                    cursor={{
                      stroke: palette.primary,
                      strokeWidth: 1,
                      strokeDasharray: "4 4",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cloudCover"
                    stroke={palette.primary}
                    strokeWidth={2}
                    fill="url(#cloudGrad)"
                    dot={false}
                    activeDot={{
                      r: 4,
                      fill: palette.primary,
                      stroke: palette.base100,
                      strokeWidth: 2,
                    }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            );
          })()
        : null}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────

export default function NightSky() {
  const { hasHourly, isLoading, data } = useNightSkyData();
  const palette = chartPalette();

  if (isLoading) {
    return (
      <section aria-label="Night sky" aria-busy="true">
        <SectionHeader icon={Star} label="Night sky" color="text-primary" />
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body gap-4 p-4 sm:p-5">
            {/* Header: title on the left, current + best-window stats right. */}
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div>
                <div className="skeleton h-6 w-44 rounded" />
                <div className="skeleton h-4 w-52 rounded" />
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="skeleton h-9 w-40 rounded-field" />
                <div className="border-base-content/10 border-l pl-5">
                  <div className="skeleton h-9 w-48 rounded-field" />
                </div>
              </div>
            </div>

            {/* Hourly cloud-cover chart. */}
            <div className="skeleton h-[120px] w-full rounded-field" />

            {/* Hourly carousel: same 102x148 cards and edge bleed. */}
            <div className="carousel -mx-4 gap-2 px-4 pb-1 sm:-mx-5 sm:px-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <div
                  key={index}
                  className="carousel-item skeleton h-[148px] w-[102px] shrink-0 rounded-field"
                />
              ))}
            </div>

            {/* 7-night outlook: heading, carousel cards, swipe hint. */}
            <div className="border-base-content/10 border-t pt-4">
              <div className="mb-3 flex min-h-[21px] flex-wrap items-center gap-2">
                <div className="skeleton h-5 w-32 rounded" />
                <div className="skeleton h-4 w-28 rounded" />
              </div>
              <div className="carousel flex -mx-4 w-[calc(100%+2rem)] gap-3 px-4 pb-1 sm:-mx-5 sm:w-[calc(100%+2.5rem)] sm:px-5">
                {Array.from({ length: 7 }).map((_, index) => (
                  <div
                    key={index}
                    className="carousel-item skeleton h-[171.5px] w-[158px] shrink-0 rounded-field"
                  />
                ))}
              </div>
              <div className="skeleton mt-2 h-8 w-full rounded sm:h-4" />
            </div>

            {/* Footer: light-pollution link and optional dark countdown badge. */}
            <div className="border-base-content/10 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <div className="skeleton h-11 w-52 rounded-field" />
              <div className="skeleton h-[17.5px] w-[110px] rounded-full" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!hasHourly) {
    return (
      <section aria-label="Night sky">
        <SectionHeader icon={Star} label="Night sky" color="text-primary" />
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body p-5 text-center">
            <p className="text-base-content/60 text-sm">
              Night-sky data unavailable. Reload to retry.
            </p>
          </div>
        </div>
      </section>
    );
  }
  if (!data) return null;

  const window = windowSummary(data);

  return (
    <section aria-label="Night sky">
      <SectionHeader icon={Star} label="Night sky" color="text-primary" />

      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <h4 className="text-base-content text-base font-semibold">
                Cloud cover{" "}
                <span className="text-base-content/60 text-sm font-normal">
                  (next 24 h)
                </span>
              </h4>
              <p className="text-base-content/60 text-xs">
                Star = hourly score. Swipe for 24 hours.
              </p>
            </div>

            <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div className="flex items-center gap-2">
                <img
                  className="size-7"
                  src={getCloudSvg(data.currentCloud, data.isDaytime ? 1 : 0)}
                  alt=""
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-base-content/60">Now</dt>
                  <dd className="font-mono text-sm font-semibold">
                    {data.currentCloud}%{" "}
                    <span className="text-base-content/60 text-xs font-normal">
                      {getCloudLabel(data.currentCloud)}
                    </span>
                  </dd>
                </div>
              </div>

              <div className="border-base-content/10 border-l pl-5">
                <dt className="text-base-content/60">{window.label}</dt>
                <dd className="font-mono text-sm font-semibold">
                  {window.value}{" "}
                  <span className="text-base-content/60 text-xs font-normal">
                    {window.sub}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          <CloudChart points={data.chartPoints} palette={palette} />

          <div
            className="carousel -mx-4 gap-2 px-4 pb-1 sm:-mx-5 sm:px-5"
            role="region"
            tabIndex={0}
            aria-label="Hourly cloud cover and stargazing score"
          >
            {data.cards.map((card) => (
              <div
                key={card.time}
                className="carousel-item bg-base-300 rounded-field flex w-[84px] flex-col items-center border border-base-content/10 px-2 py-3"
              >
                <p className="text-base-content/60 text-xs font-medium">
                  {fmtTimeFromISO(card.time)}
                </p>
                <img
                  className="my-2 size-8"
                  src={getCloudSvg(card.cloudCover, card.isDay)}
                  alt=""
                  aria-hidden="true"
                />
                <p className="font-mono text-sm font-semibold">
                  {card.cloudCover}%
                </p>
                <p className="text-xs text-base-content/60">cloud</p>
                <div
                  className={`flex items-center gap-0.5 mt-1.5 text-xs font-bold ${getScoreColor(card.score)}`}
                >
                  <Star className="size-2.5" aria-hidden="true" />
                  <span>{card.score}</span>
                </div>
              </div>
            ))}
          </div>

          <SevenNightOutlook />

          <div className="border-base-content/10 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <a
              href={lightPollutionHref(data.latitude, data.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="link link-hover text-base-content/70 inline-flex min-h-11 items-center gap-1.5 text-sm"
            >
              Light pollution map · {data.locationName}
              <ExternalLink size={13} aria-hidden="true" />
            </a>
            {data.isDaytime && data.startsAt ? (
              <CountdownBadge
                target={data.startsAt}
                label="Dark in"
                className="badge-primary badge-outline"
              />
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
