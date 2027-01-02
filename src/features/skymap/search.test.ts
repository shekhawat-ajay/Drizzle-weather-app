import { describe, expect, it } from "vitest";
import {
  buildSearchIndex,
  coordinateEntry,
  coordinatesFromId,
  normalizeName,
  searchSky,
  type SearchSource,
} from "./search";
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
    id: "star/deneb",
    ra: 310.36,
    dec: 45.28,
    mag: 1.25,
    name: "Deneb",
    names: ["Deneb"],
    designations: ["Alpha Cygni", "α Cyg", "50 Cyg"],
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
  },
];

const constellations: SkyConstellation[] = [
  {
    id: "constellation/bootes",
    name: "Boötes",
    ra: 220.9,
    dec: 32.3,
    label_ra: 220.9,
    label_dec: 32.3,
    strokes: [],
  },
];

const source: SearchSource = {
  stars,
  dso,
  constellations,
  objects: {
    objects: {
      "planet/jupiter": { type: "planet", name: "Jupiter" },
      "planet/pluto": { type: "dwarf_planet", name: "Pluto" },
      "moon/io": {
        type: "moon",
        name: "Io",
        parent: "jupiter",
      },
      "shower/perseids": {
        type: "meteor_shower",
        name: "Perseids",
        ra: 48,
        dec: 58,
      },
    },
  },
};

const index = buildSearchIndex(source);

describe("normalizeName", () => {
  it("strips diacritics and case", () => {
    expect(normalizeName("Boötes")).toBe("bootes");
    expect(normalizeName("BOOTES")).toBe("bootes");
  });

  it("expands Greek letters", () => {
    expect(normalizeName("α Cyg")).toBe("alpha cyg");
    expect(normalizeName("Alpha Cygni")).toBe("alpha cygni");
  });

  it("collapses punctuation and whitespace", () => {
    expect(normalizeName("  M31 / NGC-224 ")).toBe("m31 ngc 224");
  });
});

describe("searchSky", () => {
  it("returns nothing for an empty query", () => {
    expect(searchSky(index, "   ")).toEqual([]);
  });

  it("finds a star by its primary name, case-insensitively", () => {
    expect(searchSky(index, "SIRIUS")[0]?.entry.id).toBe("star/sirius");
  });

  it("finds a star by a secondary name", () => {
    expect(searchSky(index, "dog star")[0]?.entry.id).toBe("star/sirius");
  });

  it("finds a star by a Bayer designation, spelled or with a Greek letter", () => {
    expect(searchSky(index, "alpha cma")[0]?.entry.id).toBe("star/sirius");
    expect(searchSky(index, "α cma")[0]?.entry.id).toBe("star/sirius");
  });

  it("finds a deep-sky object by catalog designation", () => {
    expect(searchSky(index, "m31")[0]?.entry.id).toBe("dso/m31");
    expect(searchSky(index, "ngc 224")[0]?.entry.id).toBe("dso/m31");
  });

  it("finds a constellation regardless of diacritics", () => {
    expect(searchSky(index, "bootes")[0]?.entry.id).toBe(
      "constellation/bootes",
    );
  });

  it("finds registry objects such as planets", () => {
    expect(searchSky(index, "jup")[0]?.entry.id).toBe("planet/jupiter");
  });

  it("matches prefixes", () => {
    expect(searchSky(index, "sir")[0]?.entry.id).toBe("star/sirius");
  });

  it("falls back to fuzzy matching for a skipped letter", () => {
    expect(searchSky(index, "sirus")[0]?.entry.id).toBe("star/sirius");
  });

  it("respects the limit", () => {
    expect(searchSky(index, "a", 1)).toHaveLength(1);
  });

  it("creates a synthetic target from decimal coordinates", () => {
    const results = searchSky(index, "83.82 -5.39");
    expect(results).toHaveLength(1);
    const entry = results[0]!.entry;
    expect(entry.kind).toBe("coordinates");
    expect(entry.id).toBe("coord/83.8200/-5.3900");
    expect(entry.primary).toContain("RA 05h 35m");
    expect(entry.primary).toContain("Dec -05");
    expect(entry.ra).toBeCloseTo(83.82, 3);
    expect(entry.dec).toBeCloseTo(-5.39, 3);
  });

  it("parses sexagesimal RA/Dec with hours and degrees", () => {
    const results = searchSky(index, "5h 35m -5\u00b0 23'");
    expect(results).toHaveLength(1);
    const entry = results[0]!.entry;
    expect(entry.kind).toBe("coordinates");
    expect(entry.ra).toBeCloseTo(83.75, 2);
    expect(entry.dec).toBeCloseTo(-5.3833, 2);
  });

  it("rejects out-of-range coordinates", () => {
    expect(searchSky(index, "400 10")).toEqual([]);
    expect(searchSky(index, "10 95")).toEqual([]);
  });

  it("round-trips coordinate ids", () => {
    const parsed = searchSky(index, "83.82 -5.39")[0]!.entry;
    const decoded = coordinatesFromId(parsed.id);
    expect(decoded?.ra).toBeCloseTo(83.82, 3);
    expect(decoded?.dec).toBeCloseTo(-5.39, 3);
    expect(coordinatesFromId("coord/oops")).toBeNull();
    expect(coordinateEntry({ ra: 10, dec: 20 }).primary).toContain("RA 00h 40m");
  });

  it("tags dwarf planets and moon parents in the registry", () => {
    const pluto = index.entries.find((entry) => entry.id === "planet/pluto");
    expect(pluto?.kind).toBe("dwarf_planet");
    const io = index.entries.find((entry) => entry.id === "moon/io");
    expect(io?.kind).toBe("moon");
    expect(io?.parentId).toBe("planet/jupiter");
  });
});
