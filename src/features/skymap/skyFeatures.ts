// Shared sky overlays: sampled Milky Way band and display helpers.

/** Galactic longitude/latitude to J2000 equatorial coordinates (degrees). */
export function galacticToEquatorial(
  lDeg: number,
  bDeg: number,
): { ra: number; dec: number } {
  const l = (lDeg * Math.PI) / 180;
  const b = (bDeg * Math.PI) / 180;
  const xg = Math.cos(b) * Math.cos(l);
  const yg = Math.cos(b) * Math.sin(l);
  const zg = Math.sin(b);
  // Equatorial -> galactic matrix A; galactic -> equatorial is A^T.
  const A = [
    [-0.0548755604, -0.8734370902, -0.4838350155],
    [0.4941094279, -0.44482963, 0.7469822445],
    [-0.867666149, -0.1980763734, 0.4559837762],
  ];
  const x = A[0]![0]! * xg + A[1]![0]! * yg + A[2]![0]! * zg;
  const y = A[0]![1]! * xg + A[1]![1]! * yg + A[2]![1]! * zg;
  const z = A[0]![2]! * xg + A[1]![2]! * yg + A[2]![2]! * zg;
  const ra = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dec = (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI;
  return { ra, dec };
}

/** Three offset rings (b = -4, 0, +4 deg) sampled every 3 degrees. */
export const MILKY_WAY_RINGS: Array<Array<{ ra: number; dec: number }>> = [
  -4, 0, 4,
].map((b) =>
  Array.from({ length: 121 }, (_, index) =>
    galacticToEquatorial(index * 3, b),
  ),
);

