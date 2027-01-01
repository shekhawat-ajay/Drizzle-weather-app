import { describe, expect, it } from "vitest";
import {
  Body,
  DefineStar,
  Equator,
  Horizon,
  Observer,
  SearchRiseSet,
} from "astronomy-engine";
import {
  angularSeparationDeg,
  createHorizonFrame,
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

function azDifference(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

function altAzSeparationDeg(
  a: { alt: number; az: number },
  b: { alt: number; az: number },
): number {
  const toVec = ({
    alt,
    az,
  }: {
    alt: number;
    az: number;
  }): [number, number, number] => {
    const altRad = (alt * Math.PI) / 180;
    const azRad = (az * Math.PI) / 180;
    return [
      Math.cos(altRad) * Math.sin(azRad),
      Math.cos(altRad) * Math.cos(azRad),
      Math.sin(altRad),
    ];
  };
  const [ax, ay, az] = toVec(a);
  const [bx, by, bz] = toVec(b);
  const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  return (Math.acos(dot) * 180) / Math.PI;
}

const REFERENCE_STARS = [
  { name: "Sirius", ra: 101.2875, dec: -16.7161 },
  { name: "Vega", ra: 279.2347, dec: 38.7837 },
  { name: "Polaris", ra: 37.9546, dec: 89.2641 },
  { name: "Acrux", ra: 186.6496, dec: -63.0991 },
];

describe("createHorizonFrame", () => {
  it("precesses catalog positions to within 0.05° of astronomy-engine", () => {
    const cases = [
      { date: new Date("2026-03-20T12:00:00Z"), lat: 28.6139, lon: 77.209 },
      { date: new Date("2026-12-01T22:00:00Z"), lat: 51.5074, lon: -0.1278 },
      { date: new Date("2040-06-21T00:00:00Z"), lat: -33.8688, lon: 151.2093 },
    ];
    for (const { date, lat, lon } of cases) {
      const observer = new Observer(lat, lon, 0);
      const frame = createHorizonFrame(date, lat, lon, 0);
      for (let i = 0; i < REFERENCE_STARS.length; i += 1) {
        const star = REFERENCE_STARS[i];
        if (!star) continue;
        DefineStar(Body.Star1, star.ra / 15, star.dec, 100);
        const equ = Equator(Body.Star1, date, observer, true, true);
        const reference = Horizon(date, observer, equ.ra, equ.dec, "normal");
        const mine = frame.fromJ2000(star.ra, star.dec);
        expect(
          Math.abs(mine.alt - reference.altitude),
          `${star.name} alt at ${date.toISOString()}`,
        ).toBeLessThan(0.05);
        expect(
          azDifference(mine.az, reference.azimuth),
          `${star.name} az at ${date.toISOString()}`,
        ).toBeLessThan(0.05);
      }
    }
  });

  it("applies the visible-horizon dip at elevation", () => {
    const date = new Date("2026-06-21T00:00:00Z");
    const sea = createHorizonFrame(date, 28.6139, 77.209, 0);
    const high = createHorizonFrame(date, 28.6139, 77.209, 4000);
    expect(sea.horizonAltDeg).toBe(0);
    expect(high.horizonAltDeg).toBeCloseTo(-2.2128, 3);
  });

  it("keeps the ecliptic on the Sun's apparent track", () => {
    const date = new Date("2026-06-21T12:00:00Z");
    const lat = 28.6139;
    const lon = 77.209;
    const observer = new Observer(lat, lon, 0);
    const frame = createHorizonFrame(date, lat, lon, 0);
    const equ = Equator(Body.Sun, date, observer, true, true);
    const sun = Horizon(date, observer, equ.ra, equ.dec, "normal");
    const sunAltAz = { alt: sun.altitude, az: sun.azimuth };
    const points = frame.ecliptic(1);
    expect(points).toHaveLength(360);
    const nearest = Math.min(
      ...points.map((point) => altAzSeparationDeg(point, sunAltAz)),
    );
    // 1° sampling can be up to 0.5° from the exact longitude.
    expect(nearest).toBeLessThan(0.6);
  });

  it("matches of-date coordinates for precessed input", () => {
    const date = new Date("2026-12-01T22:00:00Z");
    const frame = createHorizonFrame(date, 51.5, -0.12, 0);
    const gone = frame.fromJ2000(101.25, -16.71);
    const precessed = precessRaDec(101.25, -16.71, date);
    const direct = frame.fromOfDate(precessed.ra, precessed.dec);
    expect(gone.alt).toBeCloseTo(direct.alt, 6);
    expect(gone.az).toBeCloseTo(direct.az, 6);
  });
});

describe("riseSetForRaDec cross-check", () => {
  const date = new Date("2026-01-01T00:00:00Z");

  it("agrees with astronomy-engine for a mid-latitude star", () => {
    const ra = 101.25;
    const dec = -16.71;
    const lat = 35;
    const lon = -100;
    DefineStar(Body.Star2, ra / 15, dec, 100);
    const observer = new Observer(lat, lon, 0);
    const mine = riseSetForRaDec(ra, dec, date, lat, lon);
    const refRise = SearchRiseSet(Body.Star2, observer, +1, date, 2);
    const refSet = SearchRiseSet(Body.Star2, observer, -1, date, 2);
    expect(mine.rise).toBeInstanceOf(Date);
    expect(mine.set).toBeInstanceOf(Date);
    expect(refRise).not.toBeNull();
    expect(refSet).not.toBeNull();
    if (!mine.rise || !mine.set || !refRise || !refSet) return;
    expect(
      Math.abs(mine.rise.getTime() - refRise.date.getTime()) / 60_000,
    ).toBeLessThan(3);
    expect(
      Math.abs(mine.set.getTime() - refSet.date.getTime()) / 60_000,
    ).toBeLessThan(3);
  });

  it("handles polar day and night without events", () => {
    const polarUp = riseSetForRaDec(100, 80, date, 78, 15);
    expect(polarUp.circumpolar).toBe(true);
    expect(polarUp.rise).toBeNull();
    expect(polarUp.set).toBeNull();
    const polarDown = riseSetForRaDec(100, -80, date, 78, 15);
    expect(polarDown.neverRises).toBe(true);
    expect(polarDown.rise).toBeNull();
    expect(polarDown.set).toBeNull();
    const northPoleUp = riseSetForRaDec(0, 45, date, 90, 0);
    expect(northPoleUp.circumpolar).toBe(true);
    const northPoleDown = riseSetForRaDec(0, -45, date, 90, 0);
    expect(northPoleDown.neverRises).toBe(true);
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
