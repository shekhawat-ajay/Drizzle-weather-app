import { describe, expect, it } from "vitest";
import {
  buildSearchIndex,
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
});
