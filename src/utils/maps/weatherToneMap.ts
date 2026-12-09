export type WeatherTone =
  | "clear"
  | "cloudy"
  | "fog"
  | "rain"
  | "snow"
  | "storm";

/**
 * WMO weather codes used by the forecast API, grouped into the six visual
 * families the weather surfaces are tinted from. Drizzle and showers fold into
 * rain, freezing rain stays with rain, and snow grains stay with snow.
 */
const TONE_BY_CODE: Record<number, WeatherTone> = {
  0: "clear",
  1: "clear",
  2: "cloudy",
  3: "cloudy",
  45: "fog",
  48: "fog",
  51: "rain",
  53: "rain",
  55: "rain",
  56: "rain",
  57: "rain",
  61: "rain",
  63: "rain",
  65: "rain",
  66: "rain",
  67: "rain",
  71: "snow",
  73: "snow",
  75: "snow",
  77: "snow",
  80: "rain",
  81: "rain",
  82: "rain",
  85: "snow",
  86: "snow",
  95: "storm",
  96: "storm",
  99: "storm",
};

/** Accent line colors. Night values are dimmer so they still read as night. */
const TONE_CLASS: Record<WeatherTone, { day: string; night: string }> = {
  clear: { day: "bg-weather-clear-day", night: "bg-weather-clear-night" },
  cloudy: { day: "bg-weather-cloudy-day", night: "bg-weather-cloudy-night" },
  fog: { day: "bg-weather-fog-day", night: "bg-weather-fog-night" },
  rain: { day: "bg-weather-rain-day", night: "bg-weather-rain-night" },
  snow: { day: "bg-weather-snow-day", night: "bg-weather-snow-night" },
  storm: { day: "bg-weather-storm-day", night: "bg-weather-storm-night" },
};

export function getWeatherTone(code: number | undefined): WeatherTone {
  return code == null ? "cloudy" : (TONE_BY_CODE[code] ?? "cloudy");
}

/** Token class for the 2px condition accent line on forecast cards. */
export function weatherToneLine(tone: WeatherTone, isDay: boolean): string {
  return isDay ? TONE_CLASS[tone].day : TONE_CLASS[tone].night;
}
