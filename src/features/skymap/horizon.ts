// Brightness helpers for objects drawn below the horizon.

/**
 * Opacity multiplier for a below-horizon object: 45% at the horizon line,
 * fading to 12% at the nadir. Above-horizon objects return 1.
 */
export function horizonDim(alt: number): number {
  if (alt >= 0) return 1;
  return Math.max(0.12, 0.45 + (alt / 90) * 0.33);
}
