// Time-travel bounds, presets, speeds, and labels for the sky map.

export const TIME_RANGE_MINUTES = 7 * 24 * 60;
export const TIME_SLIDER_STEP_MINUTES = 5;
export const PLAY_STEP_MINUTES = 15;
export const PLAY_INTERVAL_MS = 250;

export interface PlaySpeed {
  id: string;
  label: string;
  /** Simulated minutes advanced per tick. */
  stepMinutes: number;
  /** Real milliseconds between ticks. */
  intervalMs: number;
}

/** Speed ladder: 15 min, 1 h, and 4 h per tick. */
export const PLAY_SPEEDS: PlaySpeed[] = [
  { id: "1x", label: "1×", stepMinutes: 15, intervalMs: 500 },
  { id: "4x", label: "4×", stepMinutes: 60, intervalMs: 250 },
  { id: "16x", label: "16×", stepMinutes: 240, intervalMs: 200 },
];

export const DEFAULT_PLAY_SPEED = PLAY_SPEEDS[0]!;

/** Quick-jump time anchors shown as chips around the timeline. */
export const TIME_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: "Now", minutes: 0 },
  { label: "-1d", minutes: -24 * 60 },
  { label: "+1h", minutes: 60 },
  { label: "+6h", minutes: 6 * 60 },
  { label: "+1d", minutes: 24 * 60 },
];

/** Tick anchors drawn along the scrubber track. */
export const TIME_ANCHORS: Array<{ label: string; minutes: number }> = [
  { label: "-7d", minutes: -TIME_RANGE_MINUTES },
  { label: "-1d", minutes: -24 * 60 },
  { label: "Now", minutes: 0 },
  { label: "+1d", minutes: 24 * 60 },
  { label: "+7d", minutes: TIME_RANGE_MINUTES },
];

export function clampTimeOffset(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;
  return Math.max(-TIME_RANGE_MINUTES, Math.min(TIME_RANGE_MINUTES, minutes));
}

/** Advance one play tick, stopping at the end of the scrubber range. */
export function advanceTimeOffset(
  minutes: number,
  stepMinutes = PLAY_STEP_MINUTES,
): number {
  return clampTimeOffset(minutes + stepMinutes);
}

/** "+1d 3h" / "-45m" / "Now" label for the current scrubber offset. */
export function formatTimeOffset(minutes: number): string {
  const clamped = clampTimeOffset(minutes);
  if (Math.abs(clamped) < 1) return "Now";

  const sign = clamped > 0 ? "+" : "\u2212";
  let remaining = Math.abs(Math.round(clamped));
  const days = Math.floor(remaining / (24 * 60));
  remaining -= days * 24 * 60;
  const hours = Math.floor(remaining / 60);
  const mins = remaining - hours * 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 && days === 0) parts.push(`${mins}m`);
  return `${sign}${parts.join(" ")}`;
}

/** Signed offset in minutes from real now to a chosen date. */
export function offsetMinutesBetween(now: Date, target: Date): number {
  return clampTimeOffset(Math.round((target.getTime() - now.getTime()) / 60_000));
}
