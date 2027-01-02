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

  it("ships enough stars for the full catalog tier with distances", () => {
    const full = load<SkyStar[]>("stars.full.json");
    expect(full.length).toBeGreaterThan(6000);
    const sirius = full.find((star) => star.id === "star/sirius");
    expect(sirius?.distLy).toBeGreaterThan(0);
    expect(sirius?.distLy).toBeLessThan(20);
  });

  it("registers dwarf planets and planetary moons with orbital elements", () => {
    const registry = load<SkyObjectRegistry>("objects.json");
    expect(registry.objects["planet/pluto"]?.type).toBe("dwarf_planet");
    const moons = Object.entries(registry.objects).filter(
      ([id, entry]) => entry.type === "moon" && id !== "planet/moon",
    );
    expect(moons).toHaveLength(16);
    for (const [id, moon] of moons) {
      expect(moon.parent, id).toMatch(/^[a-z]+$/);
      expect(moon.elements?.P, id).toBeGreaterThan(0);
      expect(Number.isFinite(moon.elements?.a), id).toBe(true);
      expect(Number.isFinite(moon.elements?.poleRa), id).toBe(true);
      expect(Number.isFinite(moon.elements?.poleDec), id).toBe(true);
    }
  });

  it("uses only known types and resolvable search/see-also ids", () => {
    const registry = load<SkyObjectRegistry>("objects.json");
    const types = new Set(load<TypeFile>("types.json").types.map((t) => t.code));
    for (const [id, entry] of Object.entries(registry.objects)) {
      expect(types.has(entry.type), id).toBe(true);
    }
    const knownIds = new Set(Object.keys(registry.objects));
    for (const item of load<SkyDso[]>("dso.json")) knownIds.add(item.id);
    for (const item of load<ConstellationFile>("constellations.json").constellations) {
      knownIds.add(item.id);
    }
    for (const item of load<SkyStar[]>("stars.full.json")) knownIds.add(item.id);
    for (const [id, object] of Object.entries(registry.objects)) {
      for (const target of object.seeAlso ?? []) {
        expect(knownIds.has(target), `${id} sees ${target}`).toBe(true);
      }
    }
    for (const [id, media] of Object.entries(registry.media ?? {})) {
      expect(knownIds.has(id), `media key ${id}`).toBe(true);
      for (const target of media.seeAlso ?? []) {
        expect(knownIds.has(target), `media ${id} sees ${target}`).toBe(true);
      }
    }
  });

  it("ships complete NASA photo metadata and fun facts", () => {
    const registry = load<SkyObjectRegistry>("objects.json");
    const media = registry.media ?? {};
    const entries = Object.entries(media);
    expect(entries.length).toBeGreaterThanOrEqual(40);
    const withPhotos = entries.filter(([, item]) => item.photo);
    expect(withPhotos.length).toBeGreaterThanOrEqual(30);
    for (const [id, item] of entries) {
      expect(item.funFact, id).toBeTruthy();
      expect(item.funFact!.length, id).toBeGreaterThan(20);
      if (!item.photo) continue;
      expect(item.photo.src, id).toMatch(
        /^https:\/\/images-assets\.nasa\.gov\/image\/[^/]+\/[^/]+~(?:thumb|small)\.jpg$/,
      );
      expect(item.photo.credit, id).toBeTruthy();
      expect(item.photo.alt, id).toBeTruthy();
      expect(item.photo.href, id).toMatch(
        /^https:\/\/images\.nasa\.gov\/details\/.+$/,
      );
      if (item.photo.srcSet) {
        expect(item.photo.srcSet, id).toContain("320w");
        expect(item.photo.srcSet, id).toContain("640w");
      }
    }
    const m31 = media["dso/m31"];
    expect(m31?.photo?.credit).toContain("NASA");
    expect(m31?.seeAlso?.length).toBeGreaterThan(0);
  });
});
