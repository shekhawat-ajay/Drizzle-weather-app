import { describe, expect, it } from "vitest";
import {
  Body,
  Horizon,
  Observer,
  Refraction,
  SearchRiseSet,
  Equator,
  MakeTime,
} from "astronomy-engine";
import {
  airDensity,
  apparentAltitudeDeg,
  geometricAltitudeForApparent,
  horizonAltitudeDeg,
  horizonDipDeg,
  refractionLiftDeg,
  searchApparentRiseSet,
} from "./atmosphere";

const DELHI = { lat: 28.6139, lon: 77.209 };
const SOLSTICE = new Date("2026-06-21T00:00:00Z");

describe("airDensity", () => {
  it("is 1 at sea level and decreases with elevation", () => {
    expect(airDensity(0)).toBe(1);
    expect(airDensity(1000)).toBeCloseTo(0.9075, 3);
    expect(airDensity(4000)).toBeCloseTo(0.6687, 3);
    expect(airDensity(4000)).toBeLessThan(airDensity(1000));
    expect(airDensity(1000)).toBeLessThan(airDensity(0));
  });

  it("returns sea-level density for invalid input", () => {
    expect(airDensity(Number.NaN)).toBe(1);
    expect(airDensity(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe("horizonDipDeg", () => {
  it("is zero at or below sea level", () => {
    expect(horizonDipDeg(0)).toBe(0);
    expect(horizonDipDeg(-20)).toBe(0);
    expect(horizonDipDeg(Number.NaN)).toBe(0);
  });

  it("grows with elevation and matches the refracted-horizon model", () => {
    expect(horizonDipDeg(1000)).toBeCloseTo(1.1147, 3);
    expect(horizonDipDeg(4000)).toBeCloseTo(2.2128, 3);
    expect(horizonDipDeg(4000)).toBeGreaterThan(horizonDipDeg(1000));
    expect(horizonAltitudeDeg(4000)).toBeCloseTo(-horizonDipDeg(4000), 6);
    expect(horizonAltitudeDeg(0)).toBe(0);
  });

  it("stays finite at extreme elevations", () => {
    expect(Number.isFinite(horizonDipDeg(1_000_000))).toBe(true);
    expect(horizonDipDeg(1_000_000)).toBe(horizonDipDeg(100_000));
  });
});

describe("refraction and apparent altitude", () => {
  it("matches astronomy-engine's normal refraction at sea level", () => {
    for (const alt of [-1, 0, 5, 30, 60, 89]) {
      expect(refractionLiftDeg(alt, 0)).toBeCloseTo(
        Refraction("normal", alt),
        6,
      );
    }
    expect(refractionLiftDeg(Number.NaN)).toBe(0);
    expect(refractionLiftDeg(90, 0)).toBeGreaterThanOrEqual(0);
  });

  it("scales refraction down at elevation", () => {
    const sea = refractionLiftDeg(10, 0);
    const high = refractionLiftDeg(10, 4000);
    expect(high).toBeLessThan(sea);
    expect(high).toBeCloseTo(sea * airDensity(4000), 6);
  });

  it("adds lift to geometric altitude and never exceeds the zenith", () => {
    expect(apparentAltitudeDeg(0, 0)).toBeGreaterThan(0);
    expect(apparentAltitudeDeg(45, 0)).toBeGreaterThan(45);
    expect(apparentAltitudeDeg(90, 0)).toBe(90);
    expect(apparentAltitudeDeg(0, 4000)).toBeLessThan(
      apparentAltitudeDeg(0, 0),
    );
  });

  it("inverts apparent altitude to the geometric altitude", () => {
    for (const elevation of [0, 1000, 4000]) {
      for (const target of [-2, -0.5, 0, 5, 45, 80]) {
        const geo = geometricAltitudeForApparent(target, elevation);
        expect(apparentAltitudeDeg(geo, elevation)).toBeCloseTo(target, 4);
      }
    }
  });
});

describe("searchApparentRiseSet", () => {
  it("agrees with astronomy-engine rise/set within a minute at sea level", () => {
    const observer = new Observer(DELHI.lat, DELHI.lon, 0);
    for (const [body, direction] of [
      [Body.Sun, 1],
      [Body.Sun, -1],
      [Body.Moon, 1],
      [Body.Moon, -1],
    ] as const) {
      const reference = SearchRiseSet(body, observer, direction, SOLSTICE, 2);
      const mine = searchApparentRiseSet(
        body,
        observer,
        direction,
        SOLSTICE,
        2,
      );
      expect(reference).not.toBeNull();
      expect(mine).not.toBeNull();
      if (!reference || !mine) continue;
      const diffSeconds =
        Math.abs(mine.date.getTime() - reference.date.getTime()) / 1000;
      expect(diffSeconds).toBeLessThan(60);
    }
  });

  it("dips the horizon at elevation and rises earlier than at sea level", () => {
    const observer = new Observer(DELHI.lat, DELHI.lon, 4000);
    const high = searchApparentRiseSet(
      Body.Sun,
      observer,
      +1,
      SOLSTICE,
      2,
    );
    const sea = searchApparentRiseSet(
      Body.Sun,
      new Observer(DELHI.lat, DELHI.lon, 0),
      +1,
      SOLSTICE,
      2,
    );
    expect(high).not.toBeNull();
    expect(sea).not.toBeNull();
    if (!high || !sea) return;
    const earlierMinutes =
      (sea.date.getTime() - high.date.getTime()) / 60_000;
    expect(earlierMinutes).toBeGreaterThan(5);

    // astronomy-engine with the observer 4000 m above the surrounding ground.
    const reference = SearchRiseSet(
      Body.Sun,
      observer,
      +1,
      SOLSTICE,
      2,
      4000,
    );
    expect(reference).not.toBeNull();
    if (reference) {
      expect(
        Math.abs(high.date.getTime() - reference.date.getTime()) / 1000,
      ).toBeLessThan(120);
    }
  });

  it("returns null for a Sun that never sets or rises in polar summer/winter", () => {
    const arctic = new Observer(78.22, 15.65, 0); // Longyearbyen
    expect(
      searchApparentRiseSet(Body.Sun, arctic, -1, SOLSTICE, 2),
    ).toBeNull();
    expect(
      searchApparentRiseSet(Body.Sun, arctic, +1, SOLSTICE, 2),
    ).toBeNull();

    const winter = new Date("2026-12-21T12:00:00Z");
    expect(
      searchApparentRiseSet(Body.Sun, arctic, +1, winter, 2),
    ).toBeNull();
    expect(
      searchApparentRiseSet(Body.Sun, arctic, -1, winter, 2),
    ).toBeNull();
  });
});

describe("apparentHorizon policy", () => {
  it("matches Horizon(..., 'normal') at sea level", () => {
    const observer = new Observer(DELHI.lat, DELHI.lon, 0);
    const equ = Equator(Body.Sun, SOLSTICE, observer, true, true);
    const geometric = Horizon(SOLSTICE, observer, equ.ra, equ.dec);
    const normal = Horizon(SOLSTICE, observer, equ.ra, equ.dec, "normal");
    expect(
      apparentAltitudeDeg(geometric.altitude, 0),
    ).toBeCloseTo(normal.altitude, 6);
    // MakeTime is exercised here so the shared clock helper stays in sync.
    expect(MakeTime(SOLSTICE).date.getTime()).toBe(SOLSTICE.getTime());
  });
});
