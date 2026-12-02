// Camera and orientation math for the immersive sky view.
// Independent implementation of standard rotation / look-at / perspective
// formulas; not copied from Sky Map sources.

export type Vec3 = readonly [number, number, number];

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function normalizeDegrees(degrees: number): number {
  const value = degrees % 360;
  return value < 0 ? value + 360 : value;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vecScale(a: Vec3, scale: number): Vec3 {
  return [a[0] * scale, a[1] * scale, a[2] * scale];
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vecLength(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vecNormalize(a: Vec3): Vec3 {
  const length = vecLength(a);
  return length < 1e-9 ? [0, 0, 1] : vecScale(a, 1 / length);
}

export function rotateX(v: Vec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

export function rotateY(v: Vec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

export function rotateZ(v: Vec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

/**
 * Unit vector in the local east/north/up frame.
 * x = east, y = north, z = up; azimuth is measured clockwise from north.
 */
export function enuFromAltAz(altDeg: number, azDeg: number): Vec3 {
  const alt = altDeg * DEG2RAD;
  const az = azDeg * DEG2RAD;
  return [
    Math.cos(alt) * Math.sin(az),
    Math.cos(alt) * Math.cos(az),
    Math.sin(alt),
  ];
}

export interface AzAlt {
  az: number;
  alt: number;
}

export function azAltFromEnu(vector: Vec3): AzAlt {
  const length = vecLength(vector);
  if (length < 1e-9) return { az: 0, alt: 0 };
  const alt = Math.asin(clamp(vector[2] / length, -1, 1)) * RAD2DEG;
  const az = normalizeDegrees(Math.atan2(vector[0], vector[1]) * RAD2DEG);
  return { az, alt };
}

/**
 * Direction the rear camera looks, in ENU, for a W3C DeviceOrientation pose.
 *
 * Built from the same rotation sequence the platform uses (three.js
 * DeviceOrientationControls): Ry(alpha) · Rx(beta) · Rz(-gamma), then a
 * -90° X correction so the rear camera (device −Z) is the forward axis.
 * The intermediate frame is x=east, y=up, z=south; it is converted to ENU
 * at the end. The horizon is kept level (roll is intentionally ignored).
 */
export function deviceDirection(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenAngleDeg = 0,
): Vec3 {
  let v: Vec3 = [0, 0, -1];
  // Compensate for the screen rotating (landscape) before applying the
  // device pose, matching the platform's screen-orientation correction.
  if (screenAngleDeg !== 0) v = rotateZ(v, -screenAngleDeg * DEG2RAD);
  v = rotateX(v, -Math.PI / 2);
  v = rotateZ(v, -gammaDeg * DEG2RAD);
  v = rotateX(v, betaDeg * DEG2RAD);
  v = rotateY(v, alphaDeg * DEG2RAD);
  return vecNormalize([v[0], -v[2], v[1]]);
}

/**
 * View matrix for a camera at the origin looking along `dir`, with `up` as
 * the preferred up direction. Column-major, ready for WebGL.
 */
export function viewMatrix(dir: Vec3, up: Vec3): Float32Array {
  const forward = vecNormalize(dir);
  let upHint = vecNormalize(up);
  let right = vecCross(forward, upHint);
  if (vecLength(right) < 1e-6) {
    // Looking at the zenith/nadir: pick a stable fallback.
    upHint = Math.abs(forward[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    right = vecCross(forward, upHint);
  }
  right = vecNormalize(right);
  const trueUp = vecCross(right, forward);

  const matrix = new Float32Array(16);
  matrix[0] = right[0];
  matrix[1] = trueUp[0];
  matrix[2] = -forward[0];
  matrix[3] = 0;
  matrix[4] = right[1];
  matrix[5] = trueUp[1];
  matrix[6] = -forward[1];
  matrix[7] = 0;
  matrix[8] = right[2];
  matrix[9] = trueUp[2];
  matrix[10] = -forward[2];
  matrix[11] = 0;
  matrix[12] = 0;
  matrix[13] = 0;
  matrix[14] = 0;
  matrix[15] = 1;
  return matrix;
}

/** Perspective projection matrix, column-major, for WebGL. */
export function perspectiveMatrix(
  fovYDeg: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = 1 / Math.tan((fovYDeg * DEG2RAD) / 2);
  const matrix = new Float32Array(16);
  matrix[0] = f / aspect;
  matrix[5] = f;
  matrix[10] = (far + near) / (near - far);
  matrix[11] = -1;
  matrix[14] = (2 * far * near) / (near - far);
  return matrix;
}

/** Multiply two column-major 4×4 matrices: result = a · b. */
export function multiply4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

/** Project a world-space point through `mvp` into CSS pixels. */
export function projectPoint(
  mvp: Float32Array,
  point: Vec3,
  width: number,
  height: number,
): ScreenPoint {
  const at = (index: number) => mvp[index] ?? 0;
  const x =
    at(0) * point[0] + at(4) * point[1] + at(8) * point[2] + at(12);
  const y =
    at(1) * point[0] + at(5) * point[1] + at(9) * point[2] + at(13);
  const w =
    at(3) * point[0] + at(7) * point[1] + at(11) * point[2] + at(15);
  if (w <= 1e-6) return { x: 0, y: 0, visible: false };
  const ndcX = x / w;
  const ndcY = y / w;
  if (ndcX < -1.2 || ndcX > 1.2 || ndcY < -1.2 || ndcY > 1.2) {
    return { x: 0, y: 0, visible: false };
  }
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (1 - (ndcY * 0.5 + 0.5)) * height,
    visible: true,
  };
}

const COMPASS_POINTS = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

/** 8-point compass label for an azimuth. */
export function compassPoint(azDeg: number): string {
  const index = Math.round(normalizeDegrees(azDeg) / 45) % 8;
  return COMPASS_POINTS[index] ?? "N";
}
