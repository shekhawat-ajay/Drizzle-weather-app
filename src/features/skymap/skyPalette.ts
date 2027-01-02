/**
 * Sky-map data encodings.
 *
 * Star, planet, deep-sky and constellation colors describe celestial objects,
 * not UI chrome, so they are deliberately independent of the weather/astronomy
 * UI themes. They are defined once here (resolved from the sky tokens in
 * `src/index.css`) and imported by every sky canvas and legend.
 *
 * DESIGN.md §9.2.
 */

import { alpha, themeColor } from "@/utils/chartPalette";

export interface SkyPalette {
  star: string;
  planet: string;
  moon: string;
  dso: string;
  radiant: string;
  constellation: string;
  ecliptic: string;
  base: string;
  base200: string;
  base300: string;
  text: string;
  /** Global brightness multiplier (renderer-level dim, 0.35..1). */
  dim: number;
}

/** Night-vision-safe red palette. Backgrounds stay near-black red so the
 * renderer itself emits only long-wavelength light (no CSS filter). */
const NIGHT_RED: SkyPalette = {
  star: "#ff5a45",
  planet: "#ff6b4a",
  moon: "#ff7a5c",
  dso: "#ff4a3a",
  radiant: "#ff7050",
  constellation: "#d9483a",
  ecliptic: "#ff5e4d",
  base: "#070000",
  base200: "#150202",
  base300: "#240505",
  text: "#ff8a70",
  dim: 1,
};

export interface ArcTone {
  arcStart: string;
  arcEnd: string;
  activeDotFill: string;
  activeDotStroke: string;
  eventDotFill: string;
  subLabelColor: string;
}

const FALLBACK: SkyPalette = {
  star: "#fde68a",
  planet: "#fbbf24",
  moon: "#e2e8f0",
  dso: "#6fc9cf",
  radiant: "#fb923c",
  constellation: "#94a3b8",
  ecliptic: "#38bdf8",
  base: "#12121c",
  base200: "#1b1b28",
  base300: "#262636",
  text: "#ececf5",
  dim: 1,
};

const ARC_TONES: Record<"sun" | "moon" | "planet", ArcTone> = {
  sun: {
    arcStart: "#f59e0b",
    arcEnd: "#fbbf24",
    activeDotFill: "#fef3c7",
    activeDotStroke: "#f59e0b",
    eventDotFill: "#fbbf24",
    subLabelColor: "#fbbf24",
  },
  moon: {
    arcStart: "#9cc7d9",
    arcEnd: "#c9e6f0",
    activeDotFill: "#eaf7fb",
    activeDotStroke: "#9cc7d9",
    eventDotFill: "#bfe3ef",
    subLabelColor: "#bfe3ef",
  },
  planet: {
    arcStart: "#c99450",
    arcEnd: "#f0c07a",
    activeDotFill: "#ffe6bd",
    activeDotStroke: "#c99450",
    eventDotFill: "#f0c07a",
    subLabelColor: "#f0c07a",
  },
};

let cache: { key: string; value: SkyPalette } | null = null;

export function skyPalette(): SkyPalette {
  if (typeof document === "undefined") return FALLBACK;

  const root =
    document.querySelector<HTMLElement>("[data-app-theme]") ??
    document.documentElement;
  const key = root.getAttribute("data-app-theme") ?? "";
  if (cache?.key === key) return cache.value;

  const value: SkyPalette = {
    star: themeColor("--color-sky-star", FALLBACK.star),
    planet: themeColor("--color-sky-planet", FALLBACK.planet),
    moon: themeColor("--color-sky-moon", FALLBACK.moon),
    dso: themeColor("--color-sky-dso", FALLBACK.dso),
    radiant: themeColor("--color-sky-radiant", FALLBACK.radiant),
    constellation: themeColor(
      "--color-sky-constellation",
      FALLBACK.constellation,
    ),
    ecliptic: themeColor("--color-sky-ecliptic", FALLBACK.ecliptic),
    base: themeColor("--color-base-100", FALLBACK.base),
    base200: themeColor("--color-base-200", FALLBACK.base200),
    base300: themeColor("--color-base-300", FALLBACK.base300),
    text: themeColor("--color-base-content", FALLBACK.text),
    dim: 1,
  };

  cache = { key, value };
  return value;
}

/**
 * Palette used by the sky renderers. Night mode is applied in the renderer
 * (not by a CSS filter on the stage), and `dim` is a 0.35..1 brightness
 * multiplier applied to every drawn alpha.
 */
export function skyRenderPalette(
  nightMode: boolean,
  dim = 1,
): SkyPalette {
  const safeDim = Math.max(0.35, Math.min(1, dim));
  const base = nightMode ? NIGHT_RED : skyPalette();
  return { ...base, dim: safeDim };
}

/** Alpha helper that also applies the renderer-level dim multiplier. */
export function renderAlpha(
  palette: SkyPalette,
  color: string,
  percent: number,
): string {
  return alpha(color, percent * palette.dim);
}

/** Colors for the sun/moon/planet altitude arcs (data encoding). */
export function arcTone(kind: "sun" | "moon" | "planet"): ArcTone {
  return ARC_TONES[kind];
}
