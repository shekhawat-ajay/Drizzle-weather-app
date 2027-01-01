import { describe, expect, it } from "vitest";
import {
  apparentRadiusPx,
  apparentScreenRadiusPx,
  horizonDim,
} from "./horizon";

describe("horizonDim", () => {
  it("keeps above-horizon objects at full brightness", () => {
    expect(horizonDim(0)).toBe(1);
    expect(horizonDim(45)).toBe(1);
  });

  it("dims objects as they sink below the horizon", () => {
    expect(horizonDim(-0.001)).toBeCloseTo(0.45, 2);
    expect(horizonDim(-45)).toBeCloseTo(0.285, 3);
    expect(horizonDim(-90)).toBeCloseTo(0.12, 3);
  });

  it("clamps past the nadir to the dimmest value", () => {
    expect(horizonDim(-180)).toBeCloseTo(0.12, 5);
  });

  it("shifts the fade to a dipped horizon", () => {
    // Horizon at -2°: -1° is still above the visible horizon.
    expect(horizonDim(-1, -2)).toBe(1);
    expect(horizonDim(-3, -2)).toBeCloseTo(0.45 - (1 / 90) * 0.33, 5);
    expect(horizonDim(-92, -2)).toBeCloseTo(0.12, 5);
  });
});

describe("apparentRadiusPx", () => {
  it("uses the true angular size when it is larger than the floor", () => {
    expect(apparentRadiusPx(1, 3, 10)).toBeCloseTo(5, 6);
    expect(apparentRadiusPx(2, 3, 10)).toBeCloseTo(10, 6);
  });

  it("applies the legibility floor for tiny or missing sizes", () => {
    expect(apparentRadiusPx(0.5, 4, 10)).toBe(4);
    expect(apparentRadiusPx(undefined, 4, 10)).toBe(4);
    expect(apparentRadiusPx(0, 4, 10)).toBe(4);
    expect(apparentRadiusPx(Number.NaN, 4, 10)).toBe(4);
  });
});

describe("apparentScreenRadiusPx", () => {
  it("projects the angular diameter through the current field of view", () => {
    const radius = apparentScreenRadiusPx(10, 4, 60, 600);
    const expected = 300 * (Math.tan((5 * Math.PI) / 180) / Math.tan((30 * Math.PI) / 180));
    expect(radius).toBeCloseTo(expected, 6);
    expect(apparentScreenRadiusPx(20, 4, 60, 600)).toBeGreaterThan(radius);
    expect(apparentScreenRadiusPx(10, 4, 30, 600)).toBeGreaterThan(radius);
  });

  it("keeps a minimum pixel radius for small or invalid inputs", () => {
    expect(apparentScreenRadiusPx(0.01, 4, 60, 600)).toBe(4);
    expect(apparentScreenRadiusPx(undefined, 4, 60, 600)).toBe(4);
    expect(apparentScreenRadiusPx(10, 4, 0, 600)).toBe(4);
    expect(apparentScreenRadiusPx(10, 4, 200, 600)).toBe(4);
    expect(apparentScreenRadiusPx(10, 4, 60, 0)).toBe(4);
  });
});
