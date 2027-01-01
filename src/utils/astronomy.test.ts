import { describe, expect, it } from "vitest";
import { Body, Observer, SearchRiseSet } from "astronomy-engine";
import {
  calcMoonData,
  calcMoonPosition,
  calcNextRiseSet,
  calcNextSeason,
  calcPlanetData,
  calcSunData,
  calcSunPosition,
  calcUpcomingEclipses,
} from "./astronomy";

const DELHI = { lat: 28.6139, lon: 77.209 };
const DELHI_LOCAL_DAY = new Date("2026-06-20T18:30:00Z"); // 2026-06-21 00:00 IST
const SOLSTICE_INSTANT = new Date("2026-06-21T00:00:00Z");

function expectNear(
  actual: Date | null,
  expectedIso: string,
  toleranceSeconds = 120,
) {
  expect(actual).toBeInstanceOf(Date);
  if (!actual) return;
  const diff = Math.abs(
    actual.getTime() - new Date(expectedIso).getTime(),
  ) / 1000;
  expect(diff, `${actual.toISOString()} vs ${expectedIso}`).toBeLessThan(
    toleranceSeconds,
  );
}

describe("calcSunPosition golden", () => {
  it("matches the summer-solstice morning at Delhi", () => {
    const pos = calcSunPosition(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      0,
    );
    expect(pos.altitude).toBeCloseTo(0.794, 2);
    expect(pos.azimuth).toBeCloseTo(63.279, 2);
    expect(pos.angularDiameterDeg).toBeCloseTo(0.5244, 3);
    expect(pos.isAboveHorizon).toBe(true);
    expect(pos.peakAltitude).toBeGreaterThan(80);
    expect(pos.minAltitude).toBeLessThan(5);
    expect(pos.altitudeCurve.length).toBe(61);
  });

  it("dips the horizon at elevation but still shows the same sun", () => {
    const sea = calcSunPosition(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      0,
    );
    const high = calcSunPosition(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      4000,
    );
    expect(high.altitude).toBeLessThan(sea.altitude); // thinner air, less lift
    expect(high.isAboveHorizon).toBe(true);
  });

  it("handles polar day and polar night", () => {
    const svalbard = { lat: 78.22, lon: 15.65 };
    const summer = calcSunPosition(
      svalbard.lat,
      svalbard.lon,
      SOLSTICE_INSTANT,
      0,
    );
    expect(summer.altitude).toBeCloseTo(12.116, 1);
    expect(summer.azimuth).toBeCloseTo(14.261, 1);
    expect(summer.isAboveHorizon).toBe(true);
    expect(summer.minAltitude).toBeGreaterThan(10);
    expect(summer.peakAltitude).toBeGreaterThan(33);
    expect(summer.previousEvent).toBeNull();
    expect(summer.nextEvent).toBeNull();

    const winter = calcSunPosition(
      svalbard.lat,
      svalbard.lon,
      new Date("2026-12-21T12:00:00Z"),
      0,
    );
    expect(winter.altitude).toBeLessThan(0);
    expect(winter.isAboveHorizon).toBe(false);
    expect(winter.peakAltitude).toBeLessThan(-8);
  });
});

describe("calcSunData golden", () => {
  it("matches sunrise, sunset and twilight for Delhi in June", () => {
    const data = calcSunData(DELHI.lat, DELHI.lon, DELHI_LOCAL_DAY, 0);
    expectNear(data.sunrise, "2026-06-20T23:53:48Z");
    expectNear(data.sunset, "2026-06-21T13:52:18Z");
    expectNear(data.civilDawn, "2026-06-20T23:27:09Z");
    expectNear(data.astronomicalDawn, "2026-06-20T22:19:47Z");
    expectNear(data.goldenHourStart, "2026-06-21T13:17:30Z");
    expect(data.dayLengthMinutes).not.toBeNull();
    if (data.dayLengthMinutes != null) {
      expect(data.dayLengthMinutes).toBeGreaterThan(830);
      expect(data.dayLengthMinutes).toBeLessThan(850);
    }
  });

  it("gives a longer day at altitude because the horizon dips", () => {
    const sea = calcSunData(DELHI.lat, DELHI.lon, DELHI_LOCAL_DAY, 0);
    const high = calcSunData(DELHI.lat, DELHI.lon, DELHI_LOCAL_DAY, 4000);
    expectNear(high.sunrise, "2026-06-20T23:43:25Z");
    expectNear(high.sunset, "2026-06-21T14:02:40Z");
    expect(high.sunrise).not.toBeNull();
    expect(sea.sunrise).not.toBeNull();
    if (high.sunrise && sea.sunrise) {
      expect(high.sunrise.getTime()).toBeLessThan(sea.sunrise.getTime());
    }
    if (high.dayLengthMinutes != null && sea.dayLengthMinutes != null) {
      expect(high.dayLengthMinutes).toBeGreaterThan(sea.dayLengthMinutes + 15);
    }
  });

  it("returns no events during polar day", () => {
    const data = calcSunData(78.22, 15.65, SOLSTICE_INSTANT, 0);
    expect(data.sunrise).toBeNull();
    expect(data.sunset).toBeNull();
    expect(data.dayLengthMinutes).toBeNull();
    expect(data.civilDawn).toBeNull();
    expect(data.astronomicalDawn).toBeNull();
  });

  it("cross-checks rise/set with astronomy-engine SearchRiseSet", () => {
    const observer = new Observer(DELHI.lat, DELHI.lon, 0);
    const data = calcSunData(DELHI.lat, DELHI.lon, DELHI_LOCAL_DAY, 0);
    const refRise = SearchRiseSet(Body.Sun, observer, +1, DELHI_LOCAL_DAY, 1);
    const refSet = SearchRiseSet(Body.Sun, observer, -1, DELHI_LOCAL_DAY, 1);
    expect(refRise).not.toBeNull();
    expect(refSet).not.toBeNull();
    if (!data.sunrise || !data.sunset || !refRise || !refSet) return;
    expect(
      Math.abs(data.sunrise.getTime() - refRise.date.getTime()) / 1000,
    ).toBeLessThan(60);
    expect(
      Math.abs(data.sunset.getTime() - refSet.date.getTime()) / 1000,
    ).toBeLessThan(60);
  });
});

describe("Moon golden", () => {
  it("matches position, angular diameter and phase at Delhi", () => {
    const pos = calcMoonPosition(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      0,
    );
    expect(pos.altitude).toBeCloseTo(-58.437, 2);
    expect(pos.azimuth).toBeCloseTo(355.046, 2);
    expect(pos.angularDiameterDeg).toBeCloseTo(0.5197, 3);
    expect(pos.isAboveHorizon).toBe(false);
    // The Moon is in a below-horizon window (between set and rise), so the
    // curve peaks at the upper-limb rise threshold just below the horizon.
    expect(pos.peakAltitude).toBeGreaterThan(-0.5);
    expect(pos.peakAltitude).toBeLessThan(0);
    expect(pos.minAltitude).toBeLessThanOrEqual(pos.altitude);
  });

  it("matches phase, illumination and rise/set", () => {
    const data = calcMoonData(DELHI.lat, DELHI.lon, SOLSTICE_INSTANT, 0);
    expect(data.phaseDegrees).toBeCloseTo(79.027, 2);
    expect(data.phaseName).toBe("First Quarter");
    expect(data.illuminationFraction).toBeCloseTo(0.4061, 3);
    expect(data.moonAge).toBeCloseTo(6.48, 1);
    expect(data.distanceKm).toBeGreaterThan(380_000);
    expect(data.distanceKm).toBeLessThan(386_000);
    expectNear(data.moonrise, "2026-06-21T06:18:39Z");
    expectNear(data.moonset, "2026-06-21T18:39:21Z");
  });

  it("cross-checks rise/set with astronomy-engine SearchRiseSet", () => {
    const observer = new Observer(DELHI.lat, DELHI.lon, 0);
    const data = calcMoonData(DELHI.lat, DELHI.lon, SOLSTICE_INSTANT, 0);
    const refRise = SearchRiseSet(
      Body.Moon,
      observer,
      +1,
      SOLSTICE_INSTANT,
      1,
    );
    const refSet = SearchRiseSet(
      Body.Moon,
      observer,
      -1,
      SOLSTICE_INSTANT,
      1,
    );
    expect(refRise).not.toBeNull();
    expect(refSet).not.toBeNull();
    if (!data.moonrise || !data.moonset || !refRise || !refSet) return;
    expect(
      Math.abs(data.moonrise.getTime() - refRise.date.getTime()) / 1000,
    ).toBeLessThan(60);
    expect(
      Math.abs(data.moonset.getTime() - refSet.date.getTime()) / 1000,
    ).toBeLessThan(60);
  });
});

describe("planet golden", () => {
  const expected: Record<
    string,
    { alt: number; az: number; diameter: number; mag: number; phase: number }
  > = {
    Mercury: { alt: -19.214, az: 50.397, diameter: 0.00253, mag: 0.89, phase: 0.287 },
    Venus: { alt: -30.55, az: 38.585, diameter: 0.00415, mag: -4.04, phase: 0.728 },
    Mars: { alt: 29.638, az: 83.976, diameter: 0.00122, mag: 1.29, phase: 0.956 },
    Jupiter: { alt: -22.854, az: 47.204, diameter: 0.00872, mag: -1.82, phase: 0.998 },
    Saturn: { alt: 53.861, az: 129.609, diameter: 0.00462, mag: 0.7, phase: 0.997 },
    Uranus: { alt: 22.664, az: 78.014, diameter: 0.00095, mag: 5.8, phase: 1.0 },
    Neptune: { alt: 56.982, az: 145.231, diameter: 0.00063, mag: 7.89, phase: 1.0 },
  };

  it("matches positions, sizes, magnitudes and phases", () => {
    const planets = calcPlanetData(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      SOLSTICE_INSTANT,
      0,
    );
    expect(planets.map((p) => p.name)).toEqual(Object.keys(expected));
    for (const planet of planets) {
      const ref = expected[planet.name];
      expect(ref).toBeDefined();
      if (!ref) continue;
      expect(planet.altitude, `${planet.name} alt`).toBeCloseTo(ref.alt, 2);
      expect(planet.azimuth, `${planet.name} az`).toBeCloseTo(ref.az, 2);
      expect(
        planet.angularDiameterDeg,
        `${planet.name} diameter`,
      ).toBeCloseTo(ref.diameter, 4);
      expect(planet.magnitude, `${planet.name} mag`).toBeCloseTo(ref.mag, 2);
      expect(planet.phaseFraction, `${planet.name} phase`).toBeCloseTo(
        ref.phase,
        2,
      );
      expect(planet.isAboveHorizon).toBe(
        planet.altitude >= 0,
      );
    }
  });

  it("uses the shared apparent-horizon rule for every planet", () => {
    const planets = calcPlanetData(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      SOLSTICE_INSTANT,
      4000,
    );
    for (const planet of planets) {
      expect(planet.isAboveHorizon).toBe(
        planet.altitude >= -2.2128,
      );
    }
  });
});

describe("almanac golden", () => {
  it("lists the 2026 eclipses in order", () => {
    const events = calcUpcomingEclipses(
      DELHI.lat,
      DELHI.lon,
      new Date("2026-01-01T00:00:00Z"),
      0,
    );
    const solar = events.find((event) => event.kind === "solar");
    const lunar = events.find((event) => event.kind === "lunar");
    expect(solar).toBeDefined();
    expect(lunar).toBeDefined();
    expect(solar?.type).toBe("Annular");
    expect(lunar?.type).toBe("Total");
    expect(solar?.peak.toISOString()).toMatch(/^2026-02-17/);
    expect(lunar?.peak.toISOString()).toMatch(/^2026-03-03/);
    expect(solar?.peak.getTime()).toBeLessThan(lunar?.peak.getTime() ?? 0);
  });

  it("finds the next season", () => {
    const season = calcNextSeason(new Date("2026-06-01T12:00:00Z"));
    expect(season.name).toBe("June Solstice");
    expectNear(season.date, "2026-06-21T08:25:00Z", 60);
  });

  it("returns the next rise/set window", () => {
    const data = calcNextRiseSet(
      DELHI.lat,
      DELHI.lon,
      SOLSTICE_INSTANT,
      0,
    );
    expectNear(data.nextSunrise, "2026-06-21T23:53:48Z");
    expectNear(data.nextSunset, "2026-06-21T13:52:18Z");
    expectNear(data.nextMoonrise, "2026-06-21T06:18:39Z");
    expectNear(data.nextMoonset, "2026-06-21T18:39:21Z");
    expectNear(data.nextAstronomicalDawn, "2026-06-21T22:19:47Z");
    expectNear(data.prevSunset, "2026-06-20T13:52:18Z");
  });
});
