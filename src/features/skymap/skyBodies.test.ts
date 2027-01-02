import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeMoonPositions } from "./skyBodies";
import type { SkyObjectRegistry } from "./types";

const registry = JSON.parse(
  readFileSync(
    new URL("../../../public/data/skymap/objects.json", import.meta.url),
    "utf-8",
  ),
) as SkyObjectRegistry;

const when = new Date("2026-12-01T22:00:00Z");
const observer = { latitude: 51.5074, longitude: -0.1278, elevationM: 0 };

describe("computeMoonPositions", () => {
  it("places every catalogued moon next to its parent planet", () => {
    const moons = computeMoonPositions({
      registry,
      ...observer,
      now: when,
    });
    expect(moons.length).toBe(16);
    for (const moon of moons) {
      expect(moon.id.startsWith("moon/")).toBe(true);
      expect(moon.parent).toMatch(/^[a-z]+$/);
      expect(Number.isFinite(moon.ra)).toBe(true);
      expect(Number.isFinite(moon.dec)).toBe(true);
      expect(Number.isFinite(moon.alt)).toBe(true);
      expect(Number.isFinite(moon.az)).toBe(true);
      expect(moon.alt).toBeGreaterThanOrEqual(-90);
      expect(moon.alt).toBeLessThanOrEqual(90);
      expect(moon.az).toBeGreaterThanOrEqual(0);
      expect(moon.az).toBeLessThan(360);
      expect(moon.separationDeg).toBeGreaterThanOrEqual(0);
      expect(moon.separationDeg).toBeLessThan(3);
      expect(moon.angularDiameterDeg).toBeGreaterThan(0);
    }
  });

  it("keeps Phobos close to Mars and Titan close to Saturn", () => {
    const moons = computeMoonPositions({
      registry,
      ...observer,
      now: when,
    });
    const phobos = moons.find((moon) => moon.id === "moon/phobos");
    const titan = moons.find((moon) => moon.id === "moon/titan");
    expect(phobos?.parent).toBe("mars");
    expect(titan?.parent).toBe("saturn");
    expect(phobos?.separationDeg).toBeLessThan(0.5);
    expect(titan?.separationDeg).toBeLessThan(1.5);
    expect(titan?.name).toBe("Titan");
  });

  it("inherits the parent phase and respects parent order", () => {
    const parentPhase = new Map([
      ["jupiter", { phaseFraction: 0.98, phaseAngle: 11 }],
    ]);
    const moons = computeMoonPositions({
      registry,
      ...observer,
      now: when,
      parentPhase,
    });
    const io = moons.find((moon) => moon.id === "moon/io");
    expect(io?.phaseFraction).toBe(0.98);
    expect(io?.phaseAngle).toBe(11);
    const names = moons.map((moon) => moon.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("skips registry rows without mean elements or parent", () => {
    const sparse: SkyObjectRegistry = {
      objects: {
        "moon/orphan": { type: "moon", name: "Orphan", parent: "planet/mars" },
        "moon/noparent": {
          type: "moon",
          name: "No Parent",
          elements: {
            a: 100,
            e: 0,
            omega: 0,
            m: 0,
            i: 0,
            node: 0,
            P: 1,
            poleRa: 0,
            poleDec: 90,
            epochJd: 0,
          },
        },
      },
    };
    expect(
      computeMoonPositions({ registry: sparse, ...observer, now: when }),
    ).toEqual([]);
  });
});
