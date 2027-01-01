import { describe, expect, it } from "vitest";
import { formatEventTime, resolveSkyObject } from "./objectDetails";
import type { SkyObjectContext } from "./objectDetails";
import { buildSearchIndex } from "./search";
import type { SkyConstellation, SkyDso, SkyStar } from "./types";

const stars: SkyStar[] = [
  {
    id: "star/sirius",
    ra: 101.25,
    dec: -16.71,
    mag: -1.43,
    name: "Sirius",
    names: ["Sirius", "Dog Star"],
    designations: ["Alpha Canis Majoris", "α CMa", "9 CMa"],
  },
  {
    id: "star/polaris",
    ra: 37.95,
    dec: 89.26,
    mag: 1.98,
    name: "Polaris",
    names: ["Polaris"],
    designations: ["Alpha Ursae Minoris"],
  },
  {
    id: "star/southern",
    ra: 100,
    dec: -80,
    mag: 3,
    name: "Southern Test Star",
    names: ["Southern Test Star"],
  },
];

const dso: SkyDso[] = [
  {
    id: "dso/m31",
    ra: 10.68,
    dec: 41.27,
    mag: 3.44,
    type: "galaxy.spiral",
    desig: "M31",
    name: "Andromeda Galaxy",
    names: ["Andromeda Galaxy"],
    designations: ["M31", "NGC 224"],
    sizeArcmin: 178,
  },
];

const constellations: SkyConstellation[] = [];

const index = buildSearchIndex({
  stars,
  dso,
  constellations,
  objects: {
    objects: {
      "planet/jupiter": { type: "planet", name: "Jupiter" },
      "planet/sun": { type: "planet", name: "Sun" },
      "planet/moon": { type: "planet", name: "Moon" },
      "shower/perseids": {
        type: "meteor_shower",
        name: "Perseids",
        ra: 48,
        dec: 58,
        activity: {
          from: "07-17",
          peak: "08-13",
          to: "08-24",
          peakZhr: 100,
        },
      },
    },
  },
});

const context: SkyObjectContext = {
  stars,
  dso,
  constellations,
  planets: [
    {
      name: "Jupiter",
      alt: 30,
      az: 90,
      angularDiameterDeg: 0.01,
      phaseFraction: 0.99,
    },
  ],
  sun: { alt: -40, az: 300, angularDiameterDeg: 0.524 },
  moon: {
    alt: 20,
    az: 200,
    angularDiameterDeg: 0.52,
    phaseFraction: 0.25,
    phaseAngle: 90,
  },
  latitude: 51.5,
  longitude: -0.12,
  now: new Date("2026-01-15T22:00:00Z"),
};

function entryFor(id: string) {
  const entry = index.entries.find((item) => item.id === id);
  if (!entry) throw new Error(`missing entry ${id}`);
  return entry;
}

describe("formatEventTime", () => {
  it("shows only the time for an event later the same day", () => {
    const now = new Date(2026, 0, 15, 10, 0, 0);
    const event = new Date(2026, 0, 15, 18, 30, 0);
    expect(formatEventTime(event, now)).not.toContain(",");
  });

  it("includes the date for an event on another day", () => {
    const now = new Date(2026, 0, 15, 23, 0, 0);
    const event = new Date(2026, 0, 16, 5, 0, 0);
    expect(formatEventTime(event, now)).toContain(",");
  });
});

describe("resolveSkyObject", () => {
  it("describes a deep-sky object from its catalog data", () => {
    const details = resolveSkyObject(entryFor("dso/m31"), context);
    expect(details.name).toBe("Andromeda Galaxy");
    expect(details.subtitle).toBe("Spiral galaxy");
    expect(details.description).toContain("~178′ across");
    expect(details.description).toContain("magnitude 3.4");
    expect(details.rows.find((row) => row.label === "Magnitude")?.value).toBe(
      "3.4",
    );
    expect(details.rows.find((row) => row.label === "Size")?.value).toBe(
      "178′",
    );
    expect(details.rows.find((row) => row.label === "RA")?.value).toMatch(
      /^\d{2}h \d{2}m$/,
    );
  });

  it("marks a star near the pole as circumpolar", () => {
    const details = resolveSkyObject(entryFor("star/polaris"), context);
    expect(details.aboveHorizon).toBe(true);
    expect(details.circumpolar).toBe(true);
    expect(details.riseLabel).toBe("Circumpolar");
    expect(details.setLabel).toBe("Never sets");
  });

  it("marks a far-southern star as never rising", () => {
    const details = resolveSkyObject(entryFor("star/southern"), context);
    expect(details.aboveHorizon).toBe(false);
    expect(details.neverRises).toBe(true);
    expect(details.riseLabel).toBe("Never rises");
    expect(details.setLabel).toBe("--");
  });

  it("lists designations for a named star", () => {
    const details = resolveSkyObject(entryFor("star/sirius"), context);
    expect(details.name).toBe("Sirius");
    expect(details.rows.find((row) => row.label === "Also")?.value).toContain(
      "Alpha Canis Majoris",
    );
    expect(details.riseLabel).not.toBe("--");
  });

  it("describes a planet from its current altitude", () => {
    const details = resolveSkyObject(entryFor("planet/jupiter"), context);
    expect(details.subtitle).toBe("Planet");
    expect(details.description).toContain("Jupiter is");
    expect(details.description).toContain("30° above the E horizon");
    expect(details.rows.find((row) => row.label === "Illumination")?.value).toBe(
      "99%",
    );
  });

  it("adds meteor-shower activity and radiant rows", () => {
    const details = resolveSkyObject(entryFor("shower/perseids"), context);
    expect(details.subtitle).toBe("Meteor shower");
    expect(details.description).toContain("ZHR near 100/h");
    expect(details.rows.find((row) => row.label === "Peak")?.value).toBe(
      "Aug 13",
    );
    expect(details.rows.find((row) => row.label === "Peak ZHR")?.value).toBe(
      "100/h",
    );
    expect(details.rows.find((row) => row.label === "Active")?.value).toBe(
      "Jul 17 – Aug 24",
    );
  });

  it("shows lunar illumination when phase data is present", () => {
    const details = resolveSkyObject(entryFor("planet/moon"), context);
    expect(details.rows.find((row) => row.label === "Illumination")?.value).toBe(
      "25%",
    );
  });

  it("shows true angular size in arcminutes and arcseconds", () => {
    const moon = resolveSkyObject(entryFor("planet/moon"), context);
    expect(moon.rows.find((row) => row.label === "Angular size")?.value).toBe(
      "31′",
    );
    const jupiter = resolveSkyObject(entryFor("planet/jupiter"), context);
    expect(
      jupiter.rows.find((row) => row.label === "Angular size")?.value,
    ).toBe("36″");
  });

  it("measures altitude from the dipped horizon at elevation", () => {
    const highContext: SkyObjectContext = {
      ...context,
      elevationM: 4000,
      planets: [
        {
          name: "Jupiter",
          alt: -1,
          az: 90,
          angularDiameterDeg: 0.01,
          phaseFraction: 0.99,
        },
      ],
    };
    const high = resolveSkyObject(entryFor("planet/jupiter"), highContext);
    expect(high.aboveHorizon).toBe(true);
    expect(high.description).toContain("Jupiter is 1° above the E horizon");

    const sea = resolveSkyObject(entryFor("planet/jupiter"), {
      ...highContext,
      elevationM: 0,
    });
    expect(sea.aboveHorizon).toBe(false);
    expect(sea.description).toContain("Jupiter is 1° below the E horizon");
  });

  it("formats rise and set times in the location's time zone", () => {
    const now = new Date("2026-01-15T22:00:00Z");
    const kolkata: SkyObjectContext = {
      ...context,
      now,
      timezone: "Asia/Kolkata",
    };
    const details = resolveSkyObject(entryFor("planet/sun"), kolkata);
    expect(details.riseAt).toBeInstanceOf(Date);
    expect(details.setAt).toBeInstanceOf(Date);
    if (!details.riseAt || !details.setAt) return;
    expect(details.riseLabel).toBe(
      formatEventTime(details.riseAt, now, "Asia/Kolkata"),
    );
    expect(details.setLabel).toBe(
      formatEventTime(details.setAt, now, "Asia/Kolkata"),
    );
    expect(details.riseLabel).not.toBe(
      formatEventTime(details.riseAt, now, "UTC"),
    );
  });
});
