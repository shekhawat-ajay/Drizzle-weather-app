import { useContext, useMemo } from "react";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";
import useDailyForecast from "@/hooks/weather/useDailyForecast";
import useCurrentWeather from "@/hooks/weather/useCurrentWeather";
import useHourlyForecast from "@/hooks/weather/useHourlyForecast";
import useAQI from "@/hooks/weather/useAQI";
import { useUnits } from "@/context/UnitsContext";
import { convertWindSpeed, speedUnit, convertPrecipitation, precipUnit, convertTemp, tempUnit } from "@/utils/unitConversions";
import { fmtTimeFromISO, getNowAsUTC, parseAsUTC } from "@/utils/formatters";
import { cn } from "@/utils/cn";
import getTodayIndex from "@/utils/weather/getTodayIndex";
import {
  KIND_ALERT,
  KIND_CHIP,
  KIND_META,
  KIND_TEXT,
  type Alert,
  type AlertTag,
} from "@/components/weather/alertPresentation";
import {
  TriangleAlert,
  Wind,
  CloudRain,
  Sun,
  Eye,
  Droplets,
  Gauge,
  Thermometer,
  Sunrise,
  Sunset,
  Sparkles,
  CloudSun,
  Umbrella,
  Snowflake,
  CircleCheck,
} from "lucide-react";

function AlertCard({
  alert,
  single = false,
  className,
}: {
  alert: Alert;
  single?: boolean;
  className?: string;
}) {
  const { icon: Icon, text, kind } = alert;
  const [headline, ...details] = text.split(" · ");
  const detail = details.join(" · ");

  // One fixed-height card: two headline lines and a detail line, nothing grows.
  // The status closes the detail sentence rather than claiming its own column, so
  // a single advisory reads as one block instead of a label stranded at the far
  // edge. `single` keeps a lone advisory at a readable measure, centred, instead of
  // stretching one sentence across the whole width on desktop.
  return (
    <div
      role={kind === "error" ? "alert" : undefined}
      className={cn(
        // .alert is a grid with auto columns and justify-items: start, so flex-1 on
        // the copy does nothing; give the text an explicit 1fr track and stretch it.
        "alert alert-soft grid h-[84px] w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center justify-items-stretch gap-3 overflow-hidden p-3.5",
        single && "md:mx-auto md:max-w-2xl",
        KIND_ALERT[kind],
        className,
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-field",
          KIND_CHIP[kind],
        )}
        aria-hidden="true"
      >
        <Icon size={18} strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-col justify-center">
        <p className="text-base-content line-clamp-2 min-w-0 text-sm leading-tight font-semibold [overflow-wrap:anywhere]">
          {headline}
        </p>
        <div className="flex min-w-0 items-center gap-1.5">
          {detail && (
            <p className="text-base-content/70 min-w-0 truncate text-xs leading-relaxed [overflow-wrap:anywhere]">
              {detail}
            </p>
          )}
          {detail && (
            <span aria-hidden="true" className="text-base-content/40 text-xs">
              ·
            </span>
          )}
          <span className={cn("shrink-0 text-xs font-medium", KIND_TEXT[kind])}>
            {KIND_META[kind]}
          </span>
        </div>
      </div>
    </div>
  );
}

// Helpers to slice next N hours from hourly/minutely15
function hourlySliceNextHours(hourly: { time: string[]; [k: string]: unknown }, tz: string, hours: number) {
  const nowMs = getNowAsUTC(tz);
  const endMs = nowMs + hours * 3600_000;
  const indices: number[] = [];
  for (let i = 0; i < hourly.time.length; i++) {
    const ms = parseAsUTC(hourly.time[i]!).getTime();
    if (ms >= nowMs && ms <= endMs) indices.push(i);
    if (ms > endMs) break;
  }
  return indices;
}

function minutelySliceNextHours(minutely15: { time: string[] }, tz: string, hours: number) {
  const nowMs = getNowAsUTC(tz);
  const endMs = nowMs + hours * 3600_000;
  const indices: number[] = [];
  for (let i = 0; i < minutely15.time.length; i++) {
    const ms = parseAsUTC(minutely15.time[i]!).getTime();
    if (ms >= nowMs && ms <= endMs) indices.push(i);
    if (ms > endMs) break;
  }
  return indices;
}

/** NOAA Rothfusz heat index (°C in, °C out). Below 27°C returns air temp. */
function heatIndexC(tC: number, rh: number): number {
  if (tC < 27) return tC;
  const tF = tC * 9 / 5 + 32;
  let hiF =
    -42.379 + 2.04901523 * tF + 10.14333127 * rh
    - 0.22475541 * tF * rh - 0.00683783 * tF * tF
    - 0.05481717 * rh * rh + 0.00122874 * tF * tF * rh
    + 0.00085282 * tF * rh * rh - 0.00000199 * tF * tF * rh * rh;
  // Low-humidity / high-humidity adjustments
  if (rh < 13 && tF >= 80 && tF <= 112) hiF -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(tF - 95)) / 17);
  else if (rh > 85 && tF >= 80 && tF <= 87) hiF += ((rh - 85) / 10) * ((87 - tF) / 5);
  return (hiF - 32) * 5 / 9;
}

function useWeatherAlerts(): {
  alerts: Alert[];
  isLoading: boolean;
  unavailable: boolean;
  aqiUnavailable: boolean;
  retry: () => void;
} {
  const { location } = useContext(LocationContext) as unknown as { location: ResultType };
  const tz = location.timezone ?? "UTC";
  const { units } = useUnits();
  const {
    data: daily,
    isLoading: dailyLoading,
    error: dailyError,
    mutate: mutateDaily,
  } = useDailyForecast(location.latitude, location.longitude);
  const {
    data: current,
    isLoading: currentLoading,
    error: currentError,
    mutate: mutateCurrent,
  } = useCurrentWeather(location.latitude, location.longitude);
  const {
    data: hourlyData,
    isLoading: hourlyLoading,
    error: hourlyError,
    mutate: mutateHourly,
  } = useHourlyForecast(location.latitude, location.longitude);
  const {
    data: aqiData,
    isLoading: aqiLoading,
    error: aqiError,
    mutate: mutateAQI,
  } = useAQI(location.latitude, location.longitude);

  const alerts = useMemo<Alert[]>(() => {
    const list: Alert[] = [];
    const presentTags = new Set<AlertTag>();
    const pushAlert = (alert: Alert) => {
      list.push(alert);
      presentTags.add(alert.tag);
    };
    const d = daily?.daily;
    const minutely = hourlyData?.minutely15;
    const hourly = hourlyData?.hourly;
    const hasTag = (...tags: AlertTag[]) => tags.some((tag) => presentTags.has(tag));

    // ——— Today index ———
    const todayIdx = getTodayIndex(d?.time, tz);
    const tomorrowIdx = todayIdx + 1;

    const nowMs = getNowAsUTC(tz);
    const w = current?.current;

    // Is it daytime now? (between today's sunrise and sunset) · for cross-factor suppression
    const srTodayMs = d?.sunrise?.[todayIdx] ? parseAsUTC(d.sunrise[todayIdx]!).getTime() : 0;
    const ssTodayMs = d?.sunset?.[todayIdx] ? parseAsUTC(d.sunset[todayIdx]!).getTime() : 0;
    const isDaytimeNow = srTodayMs && ssTodayMs ? (nowMs >= srTodayMs && nowMs < ssTodayMs) : (w?.isDay === 1);
    const isNight = !isDaytimeNow;
    // Actionable = still daylight left (>30min to sunset). Kills stale "today" pills in the evening.
    const actionableDay = Boolean(isDaytimeNow && ssTodayMs && nowMs < ssTodayMs - 30 * 60_000);

    const futureHasMinutelyCode = (codes: Set<number>, hours: number): string => {
      if (!minutely) return "";
      for (const i of minutelySliceNextHours(minutely, tz, hours)) {
        if (codes.has(minutely.weatherCode[i]!)) return minutely.time[i]!;
      }
      return "";
    };
    const maxProbNextHours = (hours: number): number => {
      if (!minutely) return 0;
      let m = 0;
      for (const i of minutelySliceNextHours(minutely, tz, hours)) m = Math.max(m, minutely.precipitationProbability[i]!);
      return m;
    };

    // ════════════════════════════════════════════════════════
    // TIER S · SEVERE / ERROR (red)
    // ════════════════════════════════════════════════════════
    const STORM = new Set([95, 96, 99]);
    if (w && STORM.has(w.weatherCode)) {
      pushAlert({ icon: TriangleAlert, text: "Thunderstorm right now · stay indoors if possible", kind: "error", priority: 100, tag: "storm" });
    }
    if (d && !hasTag("storm")) {
      const futureStorm = futureHasMinutelyCode(STORM, 6);
      if (futureStorm) {
        pushAlert({ icon: TriangleAlert, text: `Thunderstorm around ${fmtTimeFromISO(futureStorm)} · stay indoors if possible`, kind: "error", priority: 99, tag: "storm" });
      } else if ((d.weatherCode?.[todayIdx] !== undefined && STORM.has(d.weatherCode[todayIdx]!)) && actionableDay) {
        // Daily fallback only while storm is still possible today (not after it passed)
        pushAlert({ icon: TriangleAlert, text: "Thunderstorm expected today · stay indoors if possible", kind: "error", priority: 99, tag: "storm" });
      }
    }

    // Dense fog next 3h · visibility < 800m = error, <1500m = warning
    if (minutely) {
      const idx3h = minutelySliceNextHours(minutely, tz, 3);
      let minVis = Infinity;
      let minVisTime = "";
      for (const i of idx3h) {
        const v = minutely.visibility[i]!;
        if (v < minVis) { minVis = v; minVisTime = minutely.time[i]!; }
      }
      if (minVis < 800) {
        const visText = units === "imperial" ? `${(minVis / 1609.34).toFixed(1)} mi` : `${(minVis / 1000).toFixed(1)} km`;
        pushAlert({ icon: Eye, text: `Dense fog until ${fmtTimeFromISO(minVisTime)} · visibility ${visText}`, kind: "error", priority: 98, tag: "fog" });
      } else if (minVis < 1500) {
        const visText = units === "imperial" ? `${(minVis / 1609.34).toFixed(1)} mi` : `${(minVis / 1000).toFixed(1)} km`;
        pushAlert({ icon: Eye, text: `Foggy next few hours · visibility ${visText} around ${fmtTimeFromISO(minVisTime)}`, kind: "warning", priority: 72, tag: "fog" });
      }
      if (minutely && !hasTag("fog")) {
        const nowMsFog = getNowAsUTC(tz);
        let closestIdx = 0, minDiff = Infinity;
        for (let i = 0; i < minutely.time.length; i++) {
          const ms = parseAsUTC(minutely.time[i]!).getTime();
          const diff = Math.abs(ms - nowMsFog);
          if (diff < minDiff) { minDiff = diff; closestIdx = i; }
        }
        const nowVis = minutely.visibility[closestIdx] ?? 99999;
        if (nowVis < 800) {
          const visText = units === "imperial" ? `${(nowVis / 1609.34).toFixed(1)} mi` : `${(nowVis / 1000).toFixed(1)} km`;
          pushAlert({ icon: Eye, text: `Fog now · visibility ${visText}`, kind: "error", priority: 96, tag: "fog" });
        } else if (nowVis < 1500 && nowVis < minVis) {
          const visText = units === "imperial" ? `${(nowVis / 1609.34).toFixed(1)} mi` : `${(nowVis / 1000).toFixed(1)} km`;
          pushAlert({ icon: Eye, text: `Low visibility now ${visText}`, kind: "warning", priority: 73, tag: "fog" });
        }
      }
    }

    // Heavy precipitation sum today · time-gated (total includes past rain)
    if (d && !hasTag("storm")) {
      const sum = d.precipitationSum?.[todayIdx] ?? 0;
      const futureRain = maxProbNextHours(6);
      const stillRelevant = actionableDay || futureRain >= 50;
      if (sum >= 20 && stillRelevant) {
        const conv = convertPrecipitation(sum, units);
        pushAlert({ icon: CloudRain, text: `Heavy rain today · ${conv} ${precipUnit(units)} expected`, kind: "error", priority: 95, tag: "rain" });
      } else if (sum >= 10 && sum < 20 && stillRelevant) {
        const conv = convertPrecipitation(sum, units);
        pushAlert({ icon: CloudRain, text: `Wet day ahead · ${conv} ${precipUnit(units)} rainfall today`, kind: "warning", priority: 58, tag: "rain" });
      }
    }

    // Freezing rain / ice · WMO 56/57/66/67 (most dangerous for driving)
    {
      const ICE = new Set([56, 57, 66, 67]);
      const iceHourly = futureHasMinutelyCode(ICE, 6);
      if (iceHourly) {
        pushAlert({ icon: Snowflake, text: `Freezing rain around ${fmtTimeFromISO(iceHourly)} · ice risk, avoid travel`, kind: "error", priority: 92, tag: "ice" });
      } else if (d && ICE.has(d.weatherCode?.[todayIdx] ?? 999) && (actionableDay || maxProbNextHours(6) >= 40) && !hasTag("ice", "storm")) {
        pushAlert({ icon: Snowflake, text: `Freezing rain expected today · ice risk`, kind: "warning", priority: 89, tag: "ice" });
      }
      // Drizzle 51/53/55 · low severity info
      const DRIZZLE = new Set([51, 53, 55]);
      if (!hasTag("ice", "storm", "rain") && d && DRIZZLE.has(d.weatherCode?.[todayIdx] ?? 999) && actionableDay) {
        const dz = futureHasMinutelyCode(DRIZZLE, 3);
        pushAlert({
          icon: Droplets,
          text: dz ? `Drizzle around ${fmtTimeFromISO(dz)} · damp roads` : `Drizzle expected today · damp roads`,
          kind: "info", priority: 48, tag: "drizzle",
        });
      }
    }

    // Wind · daily strong + hourly gust timing · suppressed when fog (fog needs calm)
    const hasDenseFog = hasTag("fog");
    if (d && !hasDenseFog && !hasTag("storm")) {
      const wind = d.windSpeed10mMax?.[todayIdx] ?? 0;
      if (wind >= 50 && actionableDay) {
        const conv = convertWindSpeed(wind, units);
        pushAlert({ icon: Wind, text: `Damaging wind · ${conv} ${speedUnit(units)} gusts expected today`, kind: "error", priority: 90, tag: "wind" });
      } else if (wind >= 40 && actionableDay) {
        const conv = convertWindSpeed(wind, units);
        pushAlert({ icon: Wind, text: `Strong wind ${conv} ${speedUnit(units)} expected`, kind: "warning", priority: 70, tag: "wind" });
      }
    }
    if (hourly && !hasDenseFog && !hasTag("storm")) {
      const idx6h = hourlySliceNextHours(hourly, tz, 6);
      let maxWind = -1;
      let maxWindTime = "";
      for (const i of idx6h) {
        const ws = hourly.windSpeed10M[i]!;
        if (ws > maxWind) { maxWind = ws; maxWindTime = hourly.time[i]!; }
      }
      if (maxWind >= 30) {
        const existingStrongIdx = list.findIndex(a => a.tag === "wind");
        const conv = convertWindSpeed(maxWind, units);
        if (existingStrongIdx >= 0) {
          const dup = list[existingStrongIdx]!;
          dup.text = `Strong wind up to ${conv} ${speedUnit(units)} around ${fmtTimeFromISO(maxWindTime)}`;
          dup.priority = 71;
        } else {
          pushAlert({ icon: Wind, text: `Gusty around ${fmtTimeFromISO(maxWindTime)} · up to ${conv} ${speedUnit(units)} in next 6h`, kind: "warning", priority: 64, tag: "wind" });
        }
      }
    }

    // ════════════════════════════════════════════════════════
    // TIER A · HOURLY PRECISION WARNINGS (amber/blue)
    // ════════════════════════════════════════════════════════

    if (aqiData) {
      const aqi = aqiData.aqi;
      const prom = aqiData.prominentPollutant?.trim() ?? "";
      const promText = prom ? ` (${prom})` : "";
      if (aqi >= 301) {
        pushAlert({ icon: TriangleAlert, text: `Very poor air · AQI ${aqi}${promText} · avoid outdoor`, kind: "error", priority: 82, tag: "aqi" });
      } else if (aqi >= 201) {
        pushAlert({ icon: Eye, text: `Poor air · AQI ${aqi}${promText} · limit outdoor`, kind: "warning", priority: 61, tag: "aqi" });
      }
    }

    // Snow · WMO 71/73/75/77/85/86 · timed, daily fallback only while actionable
    {
      const snowCodes = new Set([71, 73, 75, 77, 85, 86]);
      let snowDaily = false;
      let snowTime = "";
      if (d && snowCodes.has(d.weatherCode?.[todayIdx] ?? 999)) snowDaily = true;
      if (minutely) {
        const idx3 = minutelySliceNextHours(minutely, tz, 3);
        for (const i of idx3) if (snowCodes.has(minutely.weatherCode[i]!)) { snowTime = minutely.time[i]!; break; }
      }
      if (snowTime) {
        pushAlert({ icon: CloudRain, text: `Snow expected around ${fmtTimeFromISO(snowTime)} · dress warm`, kind: "warning", priority: 85, tag: "snow" });
      } else if (snowDaily && actionableDay && !hasTag("storm")) {
        pushAlert({ icon: CloudRain, text: `Snow expected today · dress warm`, kind: "info", priority: 63, tag: "snow" });
      }
    }

    // Pressure dropping · require sustained fall (not noise spike), skip when storm/wind/rain already explains it
    if (hourly) {
      const hasStorm = hasTag("storm", "rain", "wind", "snow", "ice");
      if (!hasStorm) {
        const idx6h = hourlySliceNextHours(hourly, tz, 6);
        if (idx6h.length >= 2) {
          let minP = Infinity, maxP = -Infinity;
          for (const i of idx6h) { const p = hourly.surfacePressure[i]!; minP = Math.min(minP, p); maxP = Math.max(maxP, p); }
          const drop = maxP - minP;
          const firstP = hourly.surfacePressure[idx6h[0]!]!;
          const lastP = hourly.surfacePressure[idx6h[idx6h.length - 1]!]!;
          const netDrop = firstP - lastP;
          // Sustained fall: net drop ≥6 AND range ≥5 AND ending lower (filters spikes)
          if (netDrop >= 6 && drop >= 5 && lastP < firstP - 3) {
            const h = parseInt(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hour12: false }).format(new Date()), 10);
            const hh = Number.isNaN(h) ? 12 : (h === 24 ? 0 : h);
            let when = "this evening";
            if (hh >= 0 && hh < 6) when = "later today";
            else if (hh >= 6 && hh < 12) when = "this afternoon";
            else if (hh >= 12 && hh < 18) when = "this evening";
            else when = "tonight";
            pushAlert({ icon: Gauge, text: `Pressure dropping ${netDrop.toFixed(1)} hPa in 6h · change coming ${when}`, kind: "warning", priority: 78, tag: "pressure" });
          }
        }
      }
    }

    // Rain timing next 3h / 6h via minutely15
    if (minutely && !hasTag("storm", "ice", "snow")) {
      const idx3h = minutelySliceNextHours(minutely, tz, 3);
      let maxProb3 = -1, maxProb3Time = "";
      for (const i of idx3h) { const p = minutely.precipitationProbability[i]!; if (p > maxProb3) { maxProb3 = p; maxProb3Time = minutely.time[i]!; } }
      const idx6h = minutelySliceNextHours(minutely, tz, 6);
      let maxProb6 = -1;
      for (const i of idx6h) { const p = minutely.precipitationProbability[i]!; if (p > maxProb6) maxProb6 = p; }

      if (maxProb3 >= 70) {
        pushAlert({ icon: Umbrella, text: `Rain likely around ${fmtTimeFromISO(maxProb3Time)} · ${maxProb3}% in next 3h`, kind: "warning", priority: 75, tag: "rain" });
      } else if (maxProb3 >= 50) {
        pushAlert({ icon: CloudRain, text: `Slight rain chance ${maxProb3}% around ${fmtTimeFromISO(maxProb3Time)} (next 3h)`, kind: "info", priority: 62, tag: "rain" });
      } else if (maxProb6 >= 70) {
        pushAlert({ icon: Umbrella, text: `Rain expected later · up to ${maxProb6}% in next 6h`, kind: "info", priority: 57, tag: "rain" });
      }
    }

    // Daily high rain fallback only if hourly not already covered + still actionable
    if (d && !hasTag("storm", "ice", "snow", "rain") && actionableDay) {
      const prob = d.precipitationProbabilityMax?.[todayIdx] ?? 0;
      if (prob >= 70) {
        pushAlert({ icon: CloudRain, text: `High rain chance ${prob}% today`, kind: "info", priority: 66, tag: "rain" });
      }
    }

    // Overcast: cloudCover >=85% for 4+ of next 6h · only when sun is up
    if (hourly && isDaytimeNow) {
      const all6 = hourlySliceNextHours(hourly, tz, 6);
      const day6 = all6.filter(i => (hourly.isDay[i] as number) === 1);
      if (day6.length >= 3) {
        let overCount = 0;
        for (const i of day6) if (hourly.cloudCover[i]! >= 85) overCount++;
        const hourNow = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hour12: false }).format(new Date());
        const hRaw = parseInt(hourNow, 10);
        const h = Number.isNaN(hRaw) ? 12 : (hRaw === 24 ? 0 : hRaw);
        let textAfternoon = "Overcast all afternoon · no sun till evening";
        if (h >= 5 && h < 12) { textAfternoon = "Overcast this morning · cloudy for hours"; }
        else if (h >= 18) { textAfternoon = "Overcast this evening · no clearing yet"; }
        if (overCount >= 4) {
          pushAlert({ icon: CloudSun, text: textAfternoon, kind: "info", priority: 65, tag: "overcast" });
        }
      }
    }

    // Cold / frost · freezing in next 12h + extreme apparent cold
    {
      let minT = Infinity, minTTime = "";
      if (hourly) {
        for (const i of hourlySliceNextHours(hourly, tz, 12)) {
          const t = hourly.temperature2M[i]!;
          if (t < minT) { minT = t; minTTime = hourly.time[i]!; }
        }
      }
      const appMin = d?.apparentTemperatureMin?.[todayIdx] ?? 999;
      if (minT <= 0 && minTTime) {
        pushAlert({ icon: Snowflake, text: `Freezing ${Math.round(convertTemp(minT, units) ?? minT)}${tempUnit(units)} around ${fmtTimeFromISO(minTTime)} · frost/ice risk`, kind: "warning", priority: 84, tag: "cold" });
      } else if (appMin <= -10 && !hasTag("cold")) {
        pushAlert({ icon: Thermometer, text: `Extreme cold ${Math.round(convertTemp(appMin, units) ?? appMin)}${tempUnit(units)} today · limit exposure`, kind: "error", priority: 91, tag: "cold" });
      }
    }

    // Muggy / heat · humidity-aware via heat index + dew point
    if (hourly) {
      const idx3h = hourlySliceNextHours(hourly, tz, 3);
      const day3h = idx3h.filter(i => (hourly.isDay[i] as number) === 1);
      const hasStrongWind = hasTag("wind");
      for (const i of idx3h) {
        const t = hourly.temperature2M[i]!;
        const dp = hourly.dewPoint2M[i]!;
        const rh = hourly.relativeHumidity2M[i]!;
        const muggy = (dp >= 20 && t >= 26) || (rh >= 80 && t >= 28) || (rh >= 85 && (t - dp) <= 2 && t >= 22);
        if (muggy && !hasStrongWind) {
          pushAlert({ icon: Droplets, text: `Muggy now · dew point ${Math.round(convertTemp(dp, units) ?? dp)}° near ${Math.round(convertTemp(t, units) ?? t)}°, humidity ${rh}%`, kind: "info", priority: 59, tag: "muggy" });
          break;
        }
      }
      // Heat: max heat-index in daytime 3h, suppressed by overcast/fog/rain
      const hasOvercastHeat = hasTag("overcast", "fog", "rain", "storm");
      if (isDaytimeNow && !hasOvercastHeat && day3h.length > 0) {
        let maxHI = -Infinity, maxHITime = "", maxT = -Infinity;
        for (const i of day3h) {
          const t = hourly.temperature2M[i]!;
          const rh = hourly.relativeHumidity2M[i]!;
          const hi = heatIndexC(t, rh);
          if (hi > maxHI) { maxHI = hi; maxHITime = hourly.time[i]!; maxT = t; }
        }
        if (maxHI >= 35 || maxT >= 35) {
          const show = Math.round(convertTemp(Math.max(maxHI, maxT), units) ?? Math.max(maxHI, maxT));
          pushAlert({ icon: Thermometer, text: `Heat peak ${show}${tempUnit(units)} around ${fmtTimeFromISO(maxHITime)} · stay hydrated`, kind: "warning", priority: 69, tag: "heat" });
        }
      }
    }

    // UV · current + future precedence (peak usually 12-3).
    // NOW danger outranks FUTURE heads-up; past daily max is never used.
    {
      const hasBlocker = hasTag("overcast", "fog", "rain", "storm", "snow", "ice");
      const hasUv = hasTag("uv");
      if (!isNight && isDaytimeNow && w?.isDay !== 0 && !hasBlocker && !hasUv) {
        let nowUv = w?.uvIndex ?? -1;
        if ((nowUv < 0 || Number.isNaN(nowUv)) && hourly?.uvIndex) {
          let bestI = -1, bestDiff = Infinity;
          for (let i = 0; i < hourly.time.length; i++) {
            const diff = Math.abs(parseAsUTC(hourly.time[i]!).getTime() - nowMs);
            if (diff < bestDiff) { bestDiff = diff; bestI = i; }
          }
          if (bestI >= 0) nowUv = hourly.uvIndex[bestI] ?? -1;
        }
        let futUv = -1, futTime = "", futClear = 0, futCloud = 0;
        if (hourly?.uvIndex) {
          const idx6h = hourlySliceNextHours(hourly, tz, 6).filter(i =>
            (hourly.isDay[i] as number) === 1 && parseAsUTC(hourly.time[i]!).getTime() > nowMs
          );
          for (const i of idx6h) {
            const v = hourly.uvIndex[i] ?? -1;
            if (v > futUv) {
              futUv = v;
              futTime = hourly.time[i]!;
              futClear = hourly.uvIndexClearSky?.[i] ?? v;
              futCloud = hourly.cloudCover[i] ?? 0;
            }
          }
        }
        const attenuated = (val: number, clear: number, cloud: number) =>
          clear > 0 && val < clear * 0.4 && cloud >= 70;
        const nowTier = nowUv >= 8 ? 2 : nowUv >= 6 ? 1 : 0;
        const futTier = futUv >= 8 ? 2 : futUv >= 6 ? 1 : 0;
        if (nowTier === 2) {
          pushAlert({ icon: Sun, text: `Very high UV ${nowUv.toFixed(1)} now · limit sun`, kind: "warning", priority: 68, tag: "uv" });
        } else if (futTier === 2 && futTime) {
          pushAlert({ icon: Sun, text: `Very high UV ${futUv.toFixed(1)} around ${fmtTimeFromISO(futTime)} · limit sun`, kind: "warning", priority: 67, tag: "uv" });
        } else if (nowTier === 1) {
          pushAlert({ icon: Sun, text: `High UV ${nowUv.toFixed(1)} now · sunglasses & sunscreen`, kind: "info", priority: 60, tag: "uv" });
        } else if (futTier === 1 && futTime) {
          if (attenuated(futUv, futClear, futCloud)) {
            pushAlert({ icon: Sun, text: `UV ${futUv.toFixed(1)} around ${fmtTimeFromISO(futTime)} but cloudy · burn risk lower`, kind: "info", priority: 50, tag: "uv" });
          } else {
            pushAlert({ icon: Sun, text: `High UV ${futUv.toFixed(1)} around ${fmtTimeFromISO(futTime)} · sunglasses & sunscreen`, kind: "info", priority: 52, tag: "uv" });
          }
        }
      }
    }

    // ════════════════════════════════════════════════════════
    // TIER B · DAILY FALLBACKS · bucket-aware
    // ════════════════════════════════════════════════════════
    if (d) {
      const tMax = d.apparentTemperatureMax?.[todayIdx] ?? 0;
      const tMin = d.apparentTemperatureMin?.[todayIdx] ?? 0;
      const swing = tMax - tMin;
      const hasCloud = hasTag("overcast", "fog", "rain");
      const tMaxDisp = Math.round(convertTemp(tMax, units) ?? tMax);
      const tMinDisp = Math.round(convertTemp(tMin, units) ?? tMin);
      if (isDaytimeNow && !hasCloud && swing >= 12) {
        pushAlert({ icon: Thermometer, text: `Wide temp swing ${tMinDisp}° → ${tMaxDisp}° · layers recommended`, kind: "info", priority: 54, tag: "swing" });
      } else if (!isDaytimeNow && !hasCloud && swing >= 15) {
        pushAlert({ icon: Thermometer, text: `Wide temp swing ${tMinDisp}° → ${tMaxDisp}° tomorrow · layers`, kind: "info", priority: 54, tag: "swing" });
      }
    }

    // ════════════════════════════════════════════════════════
    // TIER C · DELIGHT / LOOKAHEAD · only if no A/B above
    // ════════════════════════════════════════════════════════
    const hasAorB = list.length > 0;
    if (!hasAorB && d) {
      const delight: Alert[] = [];

      const candidates: { timeStr: string; ms: number; kind: "sunrise" | "sunset" }[] = [];
      const pushCand = (iso: string | undefined, kind: "sunrise" | "sunset") => {
        if (!iso) return;
        candidates.push({ timeStr: iso, ms: parseAsUTC(iso).getTime(), kind });
      };
      pushCand(d.sunrise?.[todayIdx], "sunrise");
      pushCand(d.sunset?.[todayIdx], "sunset");
      pushCand(d.sunrise?.[tomorrowIdx], "sunrise");
      pushCand(d.sunset?.[tomorrowIdx], "sunset");
      if (d.sunrise?.[tomorrowIdx + 1]) pushCand(d.sunrise?.[tomorrowIdx + 1], "sunrise");
      if (d.sunset?.[tomorrowIdx + 1]) pushCand(d.sunset?.[tomorrowIdx + 1], "sunset");

      const future = candidates.filter(c => c.ms > nowMs).sort((a, b) => a.ms - b.ms);
      const next = future[0] ?? candidates.sort((a, b) => a.ms - b.ms)[0];
      if (next) {
        const diffMs = next.ms - nowMs;
        const isFuture = diffMs >= 0;
        const absMs = Math.abs(diffMs);
        const totalMin = Math.round(absMs / 60000);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        const hms = hrs > 0 ? (mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`) : `${mins} min`;
        const inText = isFuture ? hms : `${hms} ago`;
        const when = isFuture ? `in ${inText}` : `${inText}`;
        if (next.kind === "sunrise") {
          delight.push({
            icon: Sunrise,
            text: `Don't miss sunrise at ${fmtTimeFromISO(next.timeStr)} ${when} · clear morning light`,
            kind: "success",
            priority: 20,
            tag: "sun",
          });
        } else {
          delight.push({
            icon: Sunset,
            text: `Don't miss sunset at ${fmtTimeFromISO(next.timeStr)} ${when} · golden hour`,
            kind: "success",
            priority: 20,
            tag: "sun",
          });
        }
      }

      const sunsetTodayMs = d.sunset?.[todayIdx] ? parseAsUTC(d.sunset[todayIdx]!).getTime() : 0;
      if (hourly && sunsetTodayMs && nowMs > sunsetTodayMs) {
        const idx4h = minutelySliceNextHours({ time: hourly.time } as unknown as { time: string[] }, tz, 4);
        let avgCloud = 0, cnt = 0;
        for (const i of idx4h) {
          if (hourly.cloudCover?.[i] != null) { avgCloud += hourly.cloudCover[i]!; cnt++; }
        }
        if (cnt > 0) {
          avgCloud /= cnt;
          if (avgCloud < 20) {
            delight.push({ icon: Sparkles, text: `Perfect stargazing tonight · cloud ${Math.round(avgCloud)}%, ideal for night sky`, kind: "success", priority: 18, tag: "sun" });
          } else if (avgCloud < 40) {
            delight.push({ icon: Sparkles, text: `Good stargazing window · cloud ${Math.round(avgCloud)}% next few hours`, kind: "info", priority: 17, tag: "sun" });
          }
        }
      }

      if (delight.length === 0) {
        delight.push({ icon: Sun, text: `Calm day · no warnings, enjoy the weather`, kind: "success", priority: 10, tag: "sun" });
      }
      delight.sort((a, b) => b.priority - a.priority);
      const top = delight[0]!;
      pushAlert(top);
      if (delight.length >= 2 && top.priority === 20 && delight[1]!.priority >= 17) {
        pushAlert(delight[1]!);
      }
    }

    // Final sort, dedup, limit · allow 3 pills when 2+ errors (don't hide 3rd severe)
    list.sort((a, b) => b.priority - a.priority);
    const seen = new Set<string>();
    const uniq: Alert[] = [];
    for (const a of list) {
      if (!seen.has(a.text)) { seen.add(a.text); uniq.push(a); }
    }
    const errCount = uniq.filter(a => a.kind === "error").length;
    return uniq.slice(0, errCount >= 2 ? 3 : 2);
  }, [daily, current, hourlyData, aqiData, tz, units]);

  // The three forecast hooks share one request. If it failed and none of its
  // slices exist, there is no input to reason from — never claim "No advisories".
  // Show "Advisories unavailable" immediately instead of waiting for the
  // independent air-quality request to settle; AQI cannot rescue a missing forecast.
  const forecastFailed =
    Boolean(dailyError || currentError || hourlyError) &&
    !daily &&
    !current &&
    !hourlyData;
  const isLoading =
    !forecastFailed && (dailyLoading || currentLoading || hourlyLoading || aqiLoading);

  const retry = () => {
    void mutateDaily?.();
    void mutateCurrent?.();
    void mutateHourly?.();
    void mutateAQI?.();
  };

  return {
    alerts,
    isLoading,
    unavailable: !isLoading && forecastFailed,
    aqiUnavailable: !isLoading && Boolean(aqiError) && !aqiData,
    retry,
  };
}

export default function WeatherAlerts() {
  const { alerts, isLoading, unavailable, aqiUnavailable, retry } = useWeatherAlerts();
  const { location } = useContext(LocationContext) as unknown as { location: ResultType };

  // One fade per alert set: the new key restarts the container entrance when the
  // contents change, never per card.
  const signature = alerts.map((alert) => alert.text).join("|");

  const count = alerts.length;
  const multi = count > 1;
  const oddLast = multi && count % 2 === 1;

  return (
    <section
      aria-label="Weather advisories"
      aria-busy={isLoading || undefined}
      // Reserve the common footprint so the hero below does not move when
      // advisories land: two rows on mobile, one row from md up. A third
      // advisory (two or more severe alerts) is the rare case that grows.
      className="flex min-h-[178px] items-center md:min-h-[84px]"
    >
      {isLoading ? (
        <div
          aria-hidden="true"
          className="border-base-content/10 bg-base-200/60 flex h-[84px] w-full items-center gap-3 rounded-box border px-4 md:mx-auto md:max-w-2xl"
        >
          <div className="skeleton size-9 shrink-0 rounded-field" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton h-3 w-40 rounded" />
            <div className="skeleton h-3 w-56 rounded" />
          </div>
          <div className="skeleton hidden h-5 w-14 rounded-full sm:block" />
        </div>
      ) : unavailable ? (
        <div
          role="alert"
          className="alert alert-error alert-soft grid h-[84px] w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-items-stretch gap-3 overflow-hidden p-3.5"
        >
          <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-base-content line-clamp-1 text-sm leading-tight font-semibold">
              Advisories unavailable
            </p>
            <p className="text-base-content/70 line-clamp-1 text-xs leading-relaxed">
              Forecast data didn&apos;t load.
            </p>
          </div>
          <button
            type="button"
            onClick={retry}
            className="btn btn-sm shrink-0"
          >
            Retry
          </button>
        </div>
      ) : alerts.length === 0 ? (
        <div className="border-base-content/10 text-base-content/70 flex h-[84px] w-full items-center gap-3 rounded-box border px-4 text-sm">
          <CircleCheck className="text-success size-5 shrink-0" aria-hidden="true" />
          <p className="min-w-0">
            <span className="text-base-content font-medium">No advisories</span>{" "}
            for {location.name}.
            {aqiUnavailable ? " Air quality unavailable." : ""}
          </p>
        </div>
      ) : (
        <div
          key={signature}
          role="group"
          aria-label={`Advisories for ${location.name}`}
          className={cn(
            "animate-fade-in grid w-full gap-2.5",
            multi ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1",
          )}
        >
          {alerts.map((alert, index) => (
            <AlertCard
              key={alert.text}
              alert={alert}
              single={!multi}
              className={cn(
                oddLast &&
                  index === count - 1 &&
                  "md:col-span-2 md:w-[calc((100%_-_0.625rem)/2)] md:justify-self-center",
              )}
            />
          ))}
        </div>
      )}
    </section>
  );
}

