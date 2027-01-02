import { describe, expect, it } from "vitest";
import { galacticToEquatorial, MILKY_WAY_RINGS } from "./skyFeatures";

describe("galacticToEquatorial", () => {
  it("maps the galactic centre to the expected equatorial position", () => {
    const centre = galacticToEquatorial(0, 0);
    expect(centre.ra).toBeCloseTo(266.405, 1);
    expect(centre.dec).toBeCloseTo(-28.936, 1);
  });

  it("maps the north galactic pole near Coma Berenices", () => {
    const pole = galacticToEquatorial(0, 90);
    expect(pole.ra).toBeCloseTo(192.859, 1);
    expect(pole.dec).toBeCloseTo(27.128, 1);
  });

  it("returns coordinates in the canonical ranges", () => {
    for (let l = 0; l <= 360; l += 30) {
      for (let b = -90; b <= 90; b += 30) {
        const position = galacticToEquatorial(l, b);
        expect(position.ra).toBeGreaterThanOrEqual(0);
        expect(position.ra).toBeLessThan(360);
        expect(position.dec).toBeGreaterThanOrEqual(-90);
        expect(position.dec).toBeLessThanOrEqual(90);
      }
    }
  });
});

describe("MILKY_WAY_RINGS", () => {
  it("samples three latitude bands around the full galactic plane", () => {
    expect(MILKY_WAY_RINGS).toHaveLength(3);
    for (const ring of MILKY_WAY_RINGS) {
      expect(ring).toHaveLength(121);
      expect(ring.every((point) => Number.isFinite(point.ra))).toBe(true);
      expect(ring.every((point) => Number.isFinite(point.dec))).toBe(true);
    }
  });

  it("closes each ring near its starting point", () => {
    for (const ring of MILKY_WAY_RINGS) {
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      expect(Math.abs(first.dec - last.dec)).toBeLessThan(2);
      const raDelta = Math.min(
        Math.abs(first.ra - last.ra),
        360 - Math.abs(first.ra - last.ra),
      );
      expect(raDelta).toBeLessThan(2);
    }
  });

  it("passes near the galactic centre in the equator band", () => {
    const equator = MILKY_WAY_RINGS[1]!;
    const centre = galacticToEquatorial(0, 0);
    const closest = equator.reduce((best, point) => {
      const a = (point.ra * Math.PI) / 180;
      const d = (point.dec * Math.PI) / 180;
      const ca = (centre.ra * Math.PI) / 180;
      const cd = (centre.dec * Math.PI) / 180;
      const sep =
        (Math.acos(
          Math.max(
            -1,
            Math.min(
              1,
              Math.sin(d) * Math.sin(cd) +
                Math.cos(d) * Math.cos(cd) * Math.cos(a - ca),
            ),
          ),
        ) *
          180) /
        Math.PI;
      return Math.min(best, sep);
    }, Infinity);
    expect(closest).toBeLessThan(3);
  });
});
