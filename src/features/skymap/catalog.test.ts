import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type {
  SkyConstellation,
  SkyDso,
  SkyObjectRegistry,
  SkyStar,
  SkyType,
} from "./types";

function load<T>(name: string): T {
  const path = new URL(`../../../public/data/skymap/${name}`, import.meta.url);
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

interface ConstellationFile {
  culture: string;
  constellations: SkyConstellation[];
}

interface TypeFile {
  types: SkyType[];
}

describe("generated sky catalog", () => {
  it("ships bright and full star tiers with names", () => {
    const bright = load<SkyStar[]>("stars.bright.json");
    const full = load<SkyStar[]>("stars.full.json");
    expect(bright.length).toBeGreaterThan(400);
    expect(full.length).toBeGreaterThan(bright.length);
    expect(bright.every((star) => star.mag <= 4)).toBe(true);
    expect(bright.every((star) => typeof star.name === "string")).toBe(true);
    expect(bright.every((star) => Number.isFinite(star.ra))).toBe(true);
  });

  it("carries designations for named stars", () => {
    const bright = load<SkyStar[]>("stars.bright.json");
    const sirius = bright.find((star) => star.id === "star/sirius");
    expect(sirius?.name).toBe("Sirius");
    expect(sirius?.designations).toContain("Alpha Canis Majoris");
  });

  it("keeps searchable designations and names on deep-sky objects", () => {
    const dso = load<SkyDso[]>("dso.json");
    expect(dso.length).toBeGreaterThan(100);
    const m31 = dso.find((object) => object.id === "dso/m31");
    expect(m31?.name).toBe("Andromeda Galaxy");
    expect(m31?.designations).toContain("NGC 224");
    expect(m31?.sizeArcmin).toBeGreaterThan(0);
  });

  it("gives every constellation a display name", () => {
    const file = load<ConstellationFile>("constellations.json");
    expect(file.constellations).toHaveLength(89);
    expect(file.constellations.every((c) => c.name)).toBe(true);
    expect(file.constellations.find((c) => c.id === "constellation/bootes")?.name).toBe(
      "Bootes",
    );
  });

  it("ships the hierarchical type vocabulary", () => {
    const file = load<TypeFile>("types.json");
    const spiral = file.types.find((type) => type.code === "galaxy.spiral");
    expect(spiral).toBeDefined();
    expect(spiral?.parent).toBe("galaxy");
    expect(spiral?.name).toBe("Spiral galaxy");
  });

  it("ships meteor showers with activity windows", () => {
    const registry = load<SkyObjectRegistry>("objects.json");
    const perseids = registry.objects["shower/perseids"];
    expect(perseids?.name).toBe("Perseids");
    expect(perseids?.activity?.peak).toBe("08-13");
    expect(perseids?.ra).toBeCloseTo(48, 3);
  });
});
