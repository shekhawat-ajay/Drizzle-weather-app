/**
 * The one place concrete color strings are allowed for SVG/Canvas charts.
 *
 * Recharts and canvas need resolved colors, not Tailwind classes. This module
 * resolves the active theme's CSS custom properties at runtime and caches the
 * result per theme so components never inline hex or `rgba()` again.
 *
 * DESIGN.md §9.3.
 */

export interface ChartPalette {
  primary: string;
  accent: string;
  info: string;
  success: string;
  warning: string;
  error: string;
  /** Primary text color. */
  text: string;
  /** Secondary/meta text color. */
  textMuted: string;
  base100: string;
  base200: string;
  base300: string;
  /** Ordered categorical series colors (theme-aware). */
  seriesA: string;
  seriesB: string;
  seriesC: string;
}

/** Used during SSR or before the theme wrapper exists. */
const FALLBACK: ChartPalette = {
  primary: "#8b7bff",
  accent: "#f5b942",
  info: "#7cc7f0",
  success: "#6fd39a",
  warning: "#e7b25c",
  error: "#ef6a5c",
  text: "#ececf5",
  textMuted: "#a3a3b8",
  base100: "#12121c",
  base200: "#1b1b28",
  base300: "#262636",
  seriesA: "#8b7bff",
  seriesB: "#f5b942",
  seriesC: "#7cc7f0",
};

function themeRoot(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return (
    document.querySelector<HTMLElement>("[data-app-theme]") ??
    document.documentElement
  );
}

/** Read one theme custom property, with a fallback for non-DOM environments. */
export function themeColor(name: string, fallback: string): string {
  const root = themeRoot();
  if (!root) return fallback;
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  return value || fallback;
}

/** Compose an alpha variant of any resolved CSS color. */
export function alpha(color: string, percent: number): string {
  return `color-mix(in oklab, ${color} ${percent}%, transparent)`;
}

let cache: { key: string; value: ChartPalette } | null = null;

/**
 * Resolve the palette for the active theme. Call it during render (or once per
 * draw), not at module scope, so a theme change is picked up.
 */
export function chartPalette(): ChartPalette {
  const root = themeRoot();
  if (!root) return FALLBACK;

  const key = root.getAttribute("data-app-theme") ?? "";
  if (cache?.key === key) return cache.value;

  const primary = themeColor("--color-primary", FALLBACK.primary);
  const accent = themeColor("--color-accent", FALLBACK.accent);
  const info = themeColor("--color-info", FALLBACK.info);

  const value: ChartPalette = {
    primary,
    accent,
    info,
    success: themeColor("--color-success", FALLBACK.success),
    warning: themeColor("--color-warning", FALLBACK.warning),
    error: themeColor("--color-error", FALLBACK.error),
    text: themeColor("--color-base-content", FALLBACK.text),
    textMuted: alpha(themeColor("--color-base-content", FALLBACK.text), 60),
    base100: themeColor("--color-base-100", FALLBACK.base100),
    base200: themeColor("--color-base-200", FALLBACK.base200),
    base300: themeColor("--color-base-300", FALLBACK.base300),
    seriesA: primary,
    seriesB: themeColor("--color-warning", FALLBACK.warning),
    seriesC: info,
  };

  cache = { key, value };
  return value;
}
