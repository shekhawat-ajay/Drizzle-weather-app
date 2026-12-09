import { use, useMemo } from "react";
import useRecharts from "@/hooks/useRecharts";
import { Star, Cloud, Clock, Info, ExternalLink } from "lucide-react";
import { LocationContext } from "@/context/LocationContext";
import { ResultType } from "@/schema/location";
import { useOutletContext } from "react-router";
import { Body, Observer, Equator, Horizon } from "astronomy-engine";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import { getNowAsUTC, parseAsUTC, fmtTimeFromISO, fmtTime, fmtDateShortFromISO } from "@/utils/formatters";
import { computeStargazingIndex } from "@/utils/astronomy";
import type { StargazingParams } from "@/utils/astronomy";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import AstroCard from "@/components/astronomy/AstroCard";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";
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
  if (cover <= 25) return "Mostly Clear";
  if (cover <= 50) return "Partly Cloudy";
  if (cover <= 70) return "Mostly Cloudy";
  if (cover <= 90) return "Cloudy";
  return "Overcast";
}

// ── Score color ────────────────────────────────────────────────

function getScoreColor(score: number): string {
  if (score >= 60) return "text-primary";
  if (score >= 20) return "text-accent";
  return "text-base-content/60";
}

// ── Types ──────────────────────────────────────────────────────

interface HourPoint {
  ts: number;
  time: string;
  sunAlt: number;
  cloudCover: number;
  cloudCoverLow: number;
  cloudCoverMid: number;
  cloudCoverHigh: number;
  isDay: number;
  humidity: number;
  dewPoint: number;
  pressure: number;
  wind: number;
  temperature: number;
  score: number;
  label: string;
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
    <div className="border-base-content/10 bg-base-300 rounded-lg border px-3 py-2 shadow-lg text-left">
      <p className="text-base-content/60 text-xs mb-1">{fmtTimeFromISO(d.time)}</p>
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

// ── Derived values ─────────────────────────────────────────────

function getCurrentCloud(points: HourPoint[], nowMs: number): number {
  let current = points[0]?.cloudCover ?? 0;
  for (const point of points) {
    if (point.ts > nowMs) break;
    current = point.cloudCover;
  }
  return current;
}

function resolveStartsAt(
  astronomyData: AstronomyOutletContext["astronomyData"],
  nowMs: number,
): { startsAt: Date | null | undefined; startsAtIsDusk: boolean } {
  const dusk = astronomyData.sun.astronomicalDusk;
  const sunset = astronomyData.sun.sunset;
  const nextRise = astronomyData.nextRiseSet.nextSunrise;

  const startsAt =
    dusk && dusk.getTime() > nowMs
      ? dusk
      : sunset && sunset.getTime() > nowMs
        ? sunset
        : nextRise;

  return { startsAt, startsAtIsDusk: startsAt != null && startsAt === dusk };
}

function NightSkySummary({
  isDaytime,
  currentCloud,
  startsAt,
  startsAtIsDusk,
  bestWindow,
  tz,
}: {
  isDaytime: boolean;
  currentCloud: number;
  startsAt: Date | null | undefined;
  startsAtIsDusk: boolean;
  bestWindow: HourPoint | null;
  tz: string;
}) {
  const startsAtSub = startsAtIsDusk
    ? "Astronomical dusk: true darkness"
    : startsAt
      ? "Sunset: dark skies after astronomical dusk"
      : "Sun does not set today";

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AstroCard
        icon={Cloud}
        title="Cloud Cover"
        value={`${currentCloud}%`}
        sub={getCloudLabel(currentCloud)}
        accent="primary"
      />

      {isDaytime ? (
        <AstroCard
          icon={Clock}
          title="Starts At"
          value={startsAt ? fmtTime(startsAt, tz) : "--"}
          sub={startsAtSub}
          badge={
            startsAt ? (
              <CountdownBadge target={startsAt} className="badge-primary badge-outline" />
            ) : undefined
          }
          accent="primary"
        />
      ) : bestWindow ? (
        <AstroCard
          icon={Clock}
          title="Best Window"
          value={fmtTimeFromISO(bestWindow.time)}
          sub={`${fmtDateShortFromISO(bestWindow.time)} · Score ${bestWindow.score}/100 (${bestWindow.label})`}
          accent="primary"
        />
      ) : (
        <AstroCard
          icon={Clock}
          title="Best Window"
          value="--"
          sub="No clear window tonight"
          accent="muted"
        />
      )}
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────

function ScoreExplainer() {
  return (
    <details className="collapse collapse-arrow border border-base-content/10 bg-base-200 text-xs">
      <summary className="collapse-title flex items-center gap-1.5 font-medium">
        <Info size={12} /> How is the stargazing score calculated?
      </summary>
      <div className="collapse-content">
        <div className="grid gap-4 sm:grid-cols-2">
          <ul className="space-y-1 text-base-content/70 leading-relaxed list-disc pl-4">
            <li>Starts at 100. Daylight (sun above horizon) forces 0; twilight penalizes −45 civil, −15 nautical, −5 astronomical.</li>
            <li>Clouds: weighted low×50% + mid×30% + high×20%, times 0.40 (up to −40).</li>
            <li>Moonlight scaled by moon altitude: a full moon below the horizon costs 0; overhead bright moon costs −20.</li>
            <li>Humidity &gt;80% (−0.5/pt), low pressure &lt;1005 (−10), wind &gt;25 km/h (−0.3/pt), visibility &lt;10 km (−15), rain chance &gt;50% (−0.3/pt), dew spread &lt;3° (−15).</li>
          </ul>
          <div>
            <p className="text-xs font-semibold mb-2">Score scale</p>
            <ul className="space-y-1.5">
              {[
                { label: "Excellent", range: "80+", cls: "bg-primary" },
                { label: "Good", range: "60+", cls: "bg-primary/60" },
                { label: "Fair", range: "40+", cls: "bg-accent" },
                { label: "Poor", range: "20+", cls: "bg-accent/60" },
                { label: "Very Poor", range: "<20", cls: "bg-base-content/30" },
              ].map((r) => (
                <li key={r.label} className="flex items-center gap-2 text-xs">
                  <span className={`h-2 w-2 rounded-full ${r.cls}`} />
                  <span className="font-medium">{r.label}</span>
                  <span className="text-base-content/60 font-mono">{r.range}</span>
                </li>
              ))}
            </ul>
            <p className="text-base-content/60 mt-2">The page header uses this same score.</p>
          </div>
        </div>
      </div>
    </details>
  );
}

function NightSkyChart({
  chartPoints,
  cards,
  palette,
}: {
  chartPoints: HourPoint[];
  cards: HourPoint[];
  palette: ReturnType<typeof chartPalette>;
}) {
  const recharts = useRecharts();
  const chart = recharts ? (
    (() => {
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
            data={chartPoints}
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
                <stop offset="5%" stopColor={palette.primary} stopOpacity={0.4} />
                <stop offset="95%" stopColor={palette.primary} stopOpacity={0} />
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
                    (props.payload as { payload: HourPoint }[] | undefined) ?? []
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
  ) : null;

  return (
    <div className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-base-content text-base font-semibold">
            Cloud Cover{" "}
            <span className="text-base-content/60 text-sm font-normal">
              (Next 24-Hours)
            </span>
          </h4>
          <p className="text-base-content/60 text-xs">
            Star = stargazing score for that hour (0–100, higher is better)
          </p>
        </div>

        <div className="h-[120px] w-full">{chart}</div>

        {/* ── Scrollable hourly cards ── */}
        <div
          className="carousel -mx-5 gap-3 px-5 pb-1"
          role="region"
          tabIndex={0}
          aria-label="Hourly cloud cover and stargazing score"
        >
          {cards.map((card) => (
            <div
              key={card.time}
              className="carousel-item flex w-[100px] flex-col items-center rounded-field border border-base-content/10 bg-base-300 px-3 py-4"
            >
              <p className="text-base-content/60 text-xs font-medium">
                {fmtTimeFromISO(card.time)}
              </p>
              <img
                className="my-2 size-8"
                src={getCloudSvg(card.cloudCover, card.isDay)}
                alt={getCloudLabel(card.cloudCover)}
              />
              <p className="font-mono text-sm font-semibold">
                {card.cloudCover}%
              </p>
              <p className="text-xs text-base-content/60">cloud</p>
              <div className={`flex items-center gap-0.5 mt-1.5 text-xs font-bold ${getScoreColor(card.score)}`}>
                <Star className="size-2.5" />
                <span>{card.score}</span>
              </div>
            </div>
          ))}
        </div>

        <p className="text-base-content/70 text-xs">
          Swipe to see the next 24 hours.
        </p>
      </div>
    </div>
  );
}

function LightPollutionCard({
  name,
  latitude,
  longitude,
}: {
  name: string;
  latitude: number;
  longitude: number;
}) {
  return (
    <a
      href={`https://www.lightpollutionmap.info/#zoom=9&lat=${latitude}&lon=${longitude}&state=eyJiYXNlbWFwIjoiTGF5ZXJCaW5nUm9hZCIsIm92ZXJsYXkiOiJ3YTIwMTUiLCJmZWF0dXJlcyI6W10sIm92ZXJsYXljb2xvciI6ZmFsc2UsIm92ZXJsYXlvcGFjaXR5Ijo2MCwiZmVhdHVyZXNvcGFjaXR5Ijo2MH0=`}
      target="_blank"
      rel="noopener noreferrer"
      className="card group block border border-base-content/10 bg-base-200 transition-colors duration-150 hover:bg-base-300"
    >
      <div className="card-body gap-2 p-5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-base-content text-base font-semibold">
            Light Pollution{" "}
            <span className="text-base-content/60 text-sm font-normal">
              (Bortle Scale)
            </span>
          </h4>
          <span className="text-primary inline-flex items-center gap-1 text-xs font-medium">
            Open map
            <ExternalLink size={12} aria-hidden="true" />
          </span>
        </div>
        <p className="text-sm text-base-content/70">
          View the interactive light pollution map for{" "}
          <span className="text-base-content font-medium">{name}</span>.
          Darker areas on the Bortle scale indicate ideal stargazing locations
          with minimal artificial sky glow.
        </p>
      </div>
    </a>
  );
}

export default function NightSky() {
  const { location } = use(LocationContext) as unknown as {
    location: ResultType;
  };
  const { astronomyData, elevationM } = useOutletContext<AstronomyOutletContext>();
  const tz = location.timezone ?? "UTC";
  const palette = chartPalette();
  const { data } = useHourlyForecast(location.latitude, location.longitude);
  const hourly = data?.hourly;
  const minutely15 = data?.minutely15;
  const elevM = elevationM ?? 0;
  // API times are wall-clock local pretended as UTC (see formatters.ts).
  // astronomy-engine needs true UTC, so shift back by the zone offset for engine calls only.
  const utcOffsetMs = (data?.utcOffsetSeconds ?? 0) * 1000;

  const moonIllumination = astronomyData.moon.illuminationFraction;
  const sunUpNow = astronomyData.sunPosition.isAboveHorizon;

  const { chartPoints, cards, bestWindow } = useMemo(() => {
    if (!hourly) return { chartPoints: [], cards: [], bestWindow: null as HourPoint | null };

    const nowMs = getNowAsUTC(tz);
    const endMs = nowMs + 24 * 60 * 60 * 1000;
    const points: HourPoint[] = [];
    const observer = new Observer(location.latitude, location.longitude, elevM);

    // Build visibility/precipProb lookup from minutely_15
    const visMap = new Map<number, number>();
    const precipMap = new Map<number, number>();
    if (minutely15) {
      for (let i = 0; i < minutely15.time.length; i++) {
        const hourMs = Math.floor(parseAsUTC(minutely15.time[i]!).getTime() / 3600000) * 3600000;
        // Use the last value for each hour (closest to the full hour)
        visMap.set(hourMs, minutely15.visibility[i]!);
        precipMap.set(hourMs, minutely15.precipitationProbability[i]!);
      }
    }

    // Per-hour sun/moon altitude (cheap: 24 × 4 calls).
    // ms is pretend-UTC wall-clock - convert to true UTC for the engine.
    const sunMoonAlt = (ms: number): { sunAlt: number; moonAlt: number } => {
      try {
        const d = new Date(ms - utcOffsetMs);
        const sunEqu = Equator(Body.Sun, d, observer, true, true);
        const sunHor = Horizon(d, observer, sunEqu.ra, sunEqu.dec, "normal");
        const moonEqu = Equator(Body.Moon, d, observer, true, true);
        const moonHor = Horizon(d, observer, moonEqu.ra, moonEqu.dec, "normal");
        return { sunAlt: sunHor.altitude, moonAlt: moonHor.altitude };
      } catch {
        return { sunAlt: -90, moonAlt: -90 };
      }
    };

    for (let i = 0; i < hourly.time.length; i++) {
      const ms = parseAsUTC(hourly.time[i]!).getTime();
      if (ms >= nowMs && ms <= endMs) {
        const hourMs = Math.floor(ms / 3600000) * 3600000;
        const { sunAlt, moonAlt } = sunMoonAlt(ms);
        const params: StargazingParams = {
          cloudCover: hourly.cloudCover[i]!,
          cloudCoverLow: hourly.cloudCoverLow[i]!,
          cloudCoverMid: hourly.cloudCoverMid[i]!,
          cloudCoverHigh: hourly.cloudCoverHigh[i]!,
          humidity: hourly.relativeHumidity2M[i]!,
          pressure: hourly.surfacePressure[i]!,
          wind: hourly.windSpeed10M[i]!,
          visibility: visMap.get(hourMs) ?? 20000,
          precipProb: precipMap.get(hourMs) ?? 0,
          temperature: hourly.temperature2M[i]!,
          dewPoint: hourly.dewPoint2M[i]!,
          isDay: sunAlt > 0,
          moonIllumination,
          moonAltitudeDeg: moonAlt,
          sunAltitudeDeg: sunAlt,
        };
        const result = computeStargazingIndex(params);
        points.push({
          ts: ms,
          time: hourly.time[i]!,
          sunAlt,
          cloudCover: hourly.cloudCover[i]!,
          cloudCoverLow: hourly.cloudCoverLow[i]!,
          cloudCoverMid: hourly.cloudCoverMid[i]!,
          cloudCoverHigh: hourly.cloudCoverHigh[i]!,
          isDay: sunAlt > 0 ? 1 : 0,
          humidity: hourly.relativeHumidity2M[i]!,
          dewPoint: hourly.dewPoint2M[i]!,
          pressure: hourly.surfacePressure[i]!,
          wind: hourly.windSpeed10M[i]!,
          temperature: hourly.temperature2M[i]!,
          score: result.score,
          label: result.label,
        });
      }
    }

    // Best viewing window - highest score in true darkness, else any night hour
    const dark = points.filter((p) => p.sunAlt <= -12);
    const night = points.filter((p) => p.sunAlt < 0);
    const pool = dark.length > 0 ? dark : night;
    let bestHour: HourPoint | null = null;
    for (const pt of pool) {
      if (bestHour === null || pt.score > bestHour.score) bestHour = pt;
    }

    return {
      chartPoints: points,
      cards: points,
      bestWindow: bestHour,
    };
  }, [hourly, minutely15, tz, moonIllumination, location.latitude, location.longitude, utcOffsetMs, elevM]);

  if (!hourly) {
    return (
      <section aria-label="Night sky">
        <SectionHeader icon={Star} label="Night sky" color="text-primary" />
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body p-5 text-center">
            <p className="text-base-content/60 text-sm">
              Night-sky data unavailable. Hourly forecast failed to load.
            </p>
          </div>
        </div>
      </section>
    );
  }
  if (chartPoints.length === 0) return null;

  // Current hour's cloud (not just the first future point)
  const currentCloud = getCurrentCloud(chartPoints, getNowAsUTC(tz));
  const isDaytime = sunUpNow;

  // Stargazing starts at true darkness, not sunset (sunset can be hours
  // earlier, and the static sunset value may belong to a past day)
  const { startsAt, startsAtIsDusk } = resolveStartsAt(astronomyData, Date.now());

  return (
    <section aria-label="Night sky">
      <SectionHeader icon={Star} label="Night sky" color="text-primary" />

      <div className="space-y-4">
        {/* ── Summary ── */}
        <NightSkySummary
          isDaytime={isDaytime}
          currentCloud={currentCloud}
          startsAt={startsAt}
          startsAtIsDusk={startsAtIsDusk}
          bestWindow={bestWindow}
          tz={tz}
        />

        {/* ── How the score is calculated ── */}
        <ScoreExplainer />

        {/* ── 24h Cloud Cover Chart ── */}
        <NightSkyChart chartPoints={chartPoints} cards={cards} palette={palette} />

        {/* ── Light Pollution ── */}
        <LightPollutionCard
          name={location.name}
          latitude={location.latitude}
          longitude={location.longitude}
        />
      </div>
    </section>
  );
}
