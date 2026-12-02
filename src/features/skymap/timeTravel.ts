// Time-travel bounds and labels for the sky map scrubber.

export const TIME_RANGE_MINUTES = 7 * 24 * 60;
export const TIME_SLIDER_STEP_MINUTES = 5;
export const PLAY_STEP_MINUTES = 15;
export const PLAY_INTERVAL_MS = 250;

export function clampTimeOffset(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;
  return Math.max(-TIME_RANGE_MINUTES, Math.min(TIME_RANGE_MINUTES, minutes));
}

/** Advance one play tick, stopping at the end of the scrubber range. */
export function advanceTimeOffset(minutes: number): number {
  return clampTimeOffset(minutes + PLAY_STEP_MINUTES);
}

/** "+1d 3h" / "−45m" / "Now" label for the current scrubber offset. */
export function formatTimeOffset(minutes: number): string {
  const clamped = clampTimeOffset(minutes);
  if (Math.abs(clamped) < 1) return "Now";

  const sign = clamped > 0 ? "+" : "−";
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
