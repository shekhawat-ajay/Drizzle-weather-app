import { describe, expect, it } from "vitest";
import { horizonDim } from "./horizon";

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
});
