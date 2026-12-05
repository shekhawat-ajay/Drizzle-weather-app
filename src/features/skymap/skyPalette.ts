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

import { themeColor } from "@/utils/chartPalette";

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
}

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
  dso: "#a78bfa",
  radiant: "#fb923c",
  constellation: "#94a3b8",
  ecliptic: "#38bdf8",
  base: "#12121c",
  base200: "#1b1b28",
  base300: "#262636",
  text: "#ececf5",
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
    arcStart: "#8b5cf6",
    arcEnd: "#a78bfa",
    activeDotFill: "#c4b5fd",
    activeDotStroke: "#8b5cf6",
    eventDotFill: "#6366f1",
    subLabelColor: "#a78bfa",
  },
  planet: {
    arcStart: "#8b5cf6",
    arcEnd: "#a78bfa",
    activeDotFill: "#c4b5fd",
    activeDotStroke: "#8b5cf6",
    eventDotFill: "#6366f1",
    subLabelColor: "#a78bfa",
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
  };

  cache = { key, value };
  return value;
}

/** Colors for the sun/moon/planet altitude arcs (data encoding). */
export function arcTone(kind: "sun" | "moon" | "planet"): ArcTone {
  return ARC_TONES[kind];
}
