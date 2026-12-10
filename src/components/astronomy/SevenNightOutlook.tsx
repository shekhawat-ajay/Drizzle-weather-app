import { use, useMemo } from "react";
import { Body, Observer, Equator, Horizon, Illumination } from "astronomy-engine";
import { useOutletContext } from "react-router";
import { CalendarDays, Star, Moon, Cloud } from "lucide-react";
import { LocationContext } from "@/context/LocationContext";
import { ResultType } from "@/schema/location";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import { getNowAsUTC, parseAsUTC, fmtTimeFromISO, fmtDateShortFromISO, fmtWeekdayFromISO } from "@/utils/formatters";
import { computeStargazingIndex } from "@/utils/astronomy";

interface NightBest {
  nightKey: string;
  displayDate: string;
  weekday: string;
  bestTime: string;
  bestTs: number;
  score: number;
  label: string;
  cloud: number;
  moonPct: number;
}

function getScoreColor(score: number): string {
  if (score >= 60) return "text-primary";
  if (score >= 20) return "text-accent";
  return "text-base-content/60";
}

/**
 * 7-night outlook - per-night best stargazing score in darkness.
 * Like WeeklyForecast for astro: aggregates hourly + sun/moon alt + cloud.
 * Uses existing hourly (14d) + minutely15 vis/precip where available.
 */
export default function SevenNightOutlook() {
  const { location } = use(LocationContext) as unknown as { location: ResultType };
  const tz = location.timezone ?? "UTC";
  const { data } = useHourlyForecast(location.latitude, location.longitude);
  const hourly = data?.hourly;
  const minutely15 = data?.minutely15;
  // Same pretend-UTC → true-UTC correction as NightSky for engine calls
  const utcOffsetMs = (data?.utcOffsetSeconds ?? 0) * 1000;
  // Observer elevation from outlet (single fetch in AstronomyPage)
  const elevM = useOutletContext<AstronomyOutletContext>().elevationM ?? 0;

  const nights = useMemo<NightBest[]>(() => {
    if (!hourly) return [];
    const nowMs = getNowAsUTC(tz);
    const endMs = nowMs + 7 * 24 * 3600_000;
    const observer = new Observer(location.latitude, location.longitude, elevM);
    const dateFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const hourFmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hour12: false,
    });
    const localDateKey = (ms: number) => dateFmt.format(new Date(ms));
    const localHour = (ms: number) =>
      parseInt(
        hourFmt.formatToParts(new Date(ms)).find((p) => p.type === "hour")
          ?.value ?? "0",
        10,
      ) % 24;

    const visMap = new Map<number, number>();
    const precipMap = new Map<number, number>();
    if (minutely15) {
      for (let i = 0; i < minutely15.time.length; i++) {
        const hourMs = Math.floor(parseAsUTC(minutely15.time[i]!).getTime() / 3600000) * 3600000;
        visMap.set(hourMs, minutely15.visibility[i]!);
        precipMap.set(hourMs, minutely15.precipitationProbability[i]!);
      }
    }

    // nightKey -> best
    const bestByNight = new Map<string, NightBest & { ts: number }>();

    for (let i = 0; i < hourly.time.length; i++) {
      const ms = parseAsUTC(hourly.time[i]!).getTime();
      if (ms < nowMs || ms > endMs) continue;

      // Sun altitude first; skip daylight hours before doing moon work.
      let sunAlt = -90;
      const d = new Date(ms - utcOffsetMs);
      try {
        const sunEqu = Equator(Body.Sun, d, observer, true, true);
        sunAlt = Horizon(d, observer, sunEqu.ra, sunEqu.dec, "normal").altitude;
      } catch {
        continue;
      }

      // only darkness counts for "night" score
      if (sunAlt > -6) continue;

      let moonAlt = -90, moonIllum = 0;
      try {
        const moonEqu = Equator(Body.Moon, d, observer, true, true);
        moonAlt = Horizon(d, observer, moonEqu.ra, moonEqu.dec, "normal").altitude;
        moonIllum = Illumination(Body.Moon, d).phase_fraction;
      } catch {
        continue;
      }

      const hourMs = Math.floor(ms / 3600000) * 3600000;
      const result = computeStargazingIndex({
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
        isDay: false,
        moonIllumination: moonIllum,
        moonAltitudeDeg: moonAlt,
        sunAltitudeDeg: sunAlt,
      });

      // assign to evening date: hours before noon belong to previous night
      const h = localHour(ms);
      const baseKey = localDateKey(ms);
      let nightKey = baseKey;
      if (h < 12) {
        const prevMs = ms - 24 * 3600_000;
        nightKey = localDateKey(prevMs);
      }

      const prev = bestByNight.get(nightKey);
      if (!prev || result.score > prev.score) {
        bestByNight.set(nightKey, {
          nightKey,
          displayDate: fmtDateShortFromISO(nightKey),
          weekday: fmtWeekdayFromISO(nightKey),
          bestTime: hourly.time[i]!,
          bestTs: ms,
          ts: ms,
          score: result.score,
          label: result.label,
          cloud: hourly.cloudCover[i]!,
          moonPct: Math.round(moonIllum * 100),
        });
      }
    }

    return [...bestByNight.values()]
      .sort((a, b) => a.bestTs - b.bestTs)
      .slice(0, 7)
      .map(({ ts: _ts, ...rest }) => rest);
  }, [hourly, minutely15, tz, location.latitude, location.longitude, utcOffsetMs, elevM]);

  if (!hourly) return null;
  if (nights.length === 0) return null;

  const bestNight = nights.reduce((a, b) => (b.score > a.score ? b : a), nights[0]!);

  return (
    <div
      role="group"
      aria-labelledby="seven-night-outlook"
      className="border-base-content/10 border-t pt-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-2">
        <h4
          id="seven-night-outlook"
          className="text-base-content flex items-center gap-2 text-sm font-semibold"
        >
          <CalendarDays
            size={14}
            className="text-primary"
            aria-hidden="true"
          />
          7-night outlook
        </h4>
        <span className="text-base-content/60 text-xs">
          Best dark-hour score
        </span>
      </div>

      <div
        className="carousel -mx-4 w-[calc(100%+2rem)] gap-3 px-4 pb-1 sm:-mx-5 sm:w-[calc(100%+2.5rem)] sm:px-5"
        role="region"
        tabIndex={0}
        aria-label="Best stargazing score for each of the next seven nights"
      >
        {nights.map((n) => {
          const isBest = n.nightKey === bestNight.nightKey;
          return (
            <div
              key={n.nightKey}
              className={`carousel-item flex w-[132px] flex-col items-center rounded-field border px-3 py-3 text-center ${
                isBest
                  ? "border-primary/40 bg-primary/10"
                  : "border-base-content/10 bg-base-300"
              }`}
            >
              <p className="text-base-content/60 text-xs">{n.weekday}</p>
              <p className="text-base-content text-xs font-medium">{n.displayDate}</p>
              <p className={`mt-1 font-mono text-xl font-bold ${getScoreColor(n.score)}`}>
                {n.score}
              </p>
              <p className="text-base-content/60 text-xs">{n.label}</p>
              <p className="text-base-content mt-1 font-mono text-xs">{fmtTimeFromISO(n.bestTime)}</p>
              <div className="text-base-content/60 mt-1.5 flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-0.5"><Cloud size={10} />{n.cloud}%</span>
                <span className="inline-flex items-center gap-0.5"><Moon size={10} />{n.moonPct}%</span>
              </div>
              {isBest ? (
                <span className="badge badge-sm badge-primary mt-1.5 gap-1"><Star size={8} />Best</span>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="text-base-content/70 mt-2 text-xs">
        Swipe for the week. Best dark-hour score, cloud and moon each night.
      </p>
    </div>
  );
}
