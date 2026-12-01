import { describe, expect, it } from "vitest";
import {
  angularSeparationDeg,
  formatDec,
  formatRa,
  julianDay,
  normalizeDegrees,
  precessRaDec,
  raDecToAltAz,
  riseSetForRaDec,
} from "./skyMath";

const HOUR_MS = 3_600_000;

describe("julianDay", () => {
  it("returns the J2000 epoch at 2000-01-01T12:00Z", () => {
    expect(julianDay(new Date("2000-01-01T12:00:00Z"))).toBeCloseTo(
      2451545.0,
      6,
    );
  });
});

describe("normalizeDegrees", () => {
  it("wraps negatives into [0, 360)", () => {
    expect(normalizeDegrees(-10)).toBe(350);
    expect(normalizeDegrees(-370)).toBe(350);
  });

  it("wraps values above one turn", () => {
    expect(normalizeDegrees(370)).toBe(10);
    expect(normalizeDegrees(720)).toBe(0);
  });
});

describe("angularSeparationDeg", () => {
  it("is zero for identical positions", () => {
    expect(angularSeparationDeg(10, 20, 10, 20)).toBeCloseTo(0, 6);
  });

  it("is 90° for equatorial positions a quarter turn apart", () => {
    expect(angularSeparationDeg(0, 0, 90, 0)).toBeCloseTo(90, 6);
  });

  it("is 180° for opposite positions", () => {
    expect(angularSeparationDeg(0, 0, 180, 0)).toBeCloseTo(180, 6);
  });
});

describe("raDecToAltAz", () => {
  it("puts Polaris near the pole altitude for a mid-northern observer", () => {
    const { alt, az } = raDecToAltAz(
      37.95,
      89.26,
      new Date("2026-12-01T00:00:00Z"),
      45,
      0,
    );
    expect(alt).toBeGreaterThan(43);
    expect(alt).toBeLessThan(47);
    expect(Math.min(az, 360 - az)).toBeLessThan(10);
  });
});

describe("precessRaDec", () => {
  it("moves a J2000 position by a fraction of a degree over ~26 years", () => {
    const ra = 101.25;
    const dec = -16.71;
    const moved = precessRaDec(ra, dec, new Date("2026-12-01T00:00:00Z"));
    const shift = angularSeparationDeg(ra, dec, moved.ra, moved.dec);
    expect(shift).toBeGreaterThan(0.1);
    expect(shift).toBeLessThan(0.7);
  });
});

describe("riseSetForRaDec", () => {
  const date = new Date("2026-01-01T00:00:00Z");

  it("gives a roughly 12-hour arc for an equatorial star on the equator", () => {
    const result = riseSetForRaDec(0, 0, date, 0, 0);
    expect(result.rise).toBeInstanceOf(Date);
    expect(result.set).toBeInstanceOf(Date);
    if (!result.rise || !result.set) return;
    const hours = Math.abs(result.set.getTime() - result.rise.getTime()) / HOUR_MS;
    expect(hours).toBeGreaterThan(11.7);
    expect(hours).toBeLessThan(12.3);
  });

  it("flags a near-pole star as circumpolar", () => {
    const result = riseSetForRaDec(0, 89, date, 45, 0);
    expect(result.circumpolar).toBe(true);
    expect(result.rise).toBeNull();
    expect(result.set).toBeNull();
  });

  it("flags a far-southern star as never rising", () => {
    const result = riseSetForRaDec(0, -89, date, 45, 0);
    expect(result.neverRises).toBe(true);
    expect(result.rise).toBeNull();
    expect(result.set).toBeNull();
  });
});

describe("formatRa / formatDec", () => {
  it("formats right ascension as hours and minutes", () => {
    expect(formatRa(0)).toBe("00h 00m");
    expect(formatRa(15)).toBe("01h 00m");
    expect(formatRa(359.9)).toBe("00h 00m");
  });

  it("formats declination with a sign and arcminutes", () => {
    expect(formatDec(0)).toBe("+00° 00′");
    expect(formatDec(-16.71)).toBe("-16° 43′");
    expect(formatDec(46)).toBe("+46° 00′");
  });
});
