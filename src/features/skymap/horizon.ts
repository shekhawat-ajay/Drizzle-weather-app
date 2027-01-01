// Brightness and size helpers for objects drawn near/below the horizon.

/**
 * Opacity multiplier for a below-horizon object: 45% at the horizon line,
 * fading to 12% at the nadir. Above-horizon objects return 1.
 *
 * `horizonAltDeg` is the altitude of the visible horizon (0 at sea level,
 * negative when observer elevation dips the horizon).
 */
export function horizonDim(alt: number, horizonAltDeg = 0): number {
  if (alt >= horizonAltDeg) return 1;
  const depth = alt - horizonAltDeg;
  if (depth <= -90) return 0.12;
  return Math.max(0.12, 0.45 + (depth / 90) * 0.33);
}

/**
 * Draw radius in pixels from an apparent angular diameter on a linear
 * altitude scale. Never smaller than `floorPx`, so bodies stay legible when
 * the angular scale is tiny (for example the full-sky planisphere).
 */
export function apparentRadiusPx(
  diameterDeg: number | undefined,
  floorPx: number,
  pxPerDeg: number,
): number {
  if (diameterDeg == null || !Number.isFinite(diameterDeg) || diameterDeg <= 0) {
    return floorPx;
  }
  return Math.max(floorPx, (diameterDeg / 2) * pxPerDeg);
}

/**
 * Draw radius in pixels for a perspective (immersive) view from an apparent
 * angular diameter, with a legibility floor. `fovDeg` is the vertical field of
 * view and `viewportHeightPx` the CSS-pixel height of the view.
 */
export function apparentScreenRadiusPx(
  diameterDeg: number | undefined,
  floorPx: number,
  fovDeg: number,
  viewportHeightPx: number,
): number {
  if (
    diameterDeg == null ||
    !Number.isFinite(diameterDeg) ||
    diameterDeg <= 0 ||
    !Number.isFinite(fovDeg) ||
    fovDeg <= 0 ||
    fovDeg >= 180 ||
    !(viewportHeightPx > 0)
  ) {
    return floorPx;
  }
  const halfAngleRad = ((diameterDeg / 2) * Math.PI) / 180;
  const halfFovRad = ((fovDeg / 2) * Math.PI) / 180;
  const radius =
    (viewportHeightPx / 2) * (Math.tan(halfAngleRad) / Math.tan(halfFovRad));
  return Math.max(floorPx, radius);
}
