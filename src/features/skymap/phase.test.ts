import { describe, expect, it } from "vitest";
import { terminatorSemiAxis } from "./phase";

describe("phase disc math", () => {
  it("maps lit fraction to the projected terminator width", () => {
    expect(terminatorSemiAxis(10, 1)).toBeCloseTo(10, 6);
    expect(terminatorSemiAxis(10, 0.5)).toBeCloseTo(0, 6);
    expect(terminatorSemiAxis(10, 0)).toBeCloseTo(10, 6);
    expect(terminatorSemiAxis(10, 0.75)).toBeCloseTo(5, 6);
  });

  it("clamps fractions outside 0–1", () => {
    expect(terminatorSemiAxis(10, -2)).toBeCloseTo(10, 6);
    expect(terminatorSemiAxis(10, 3)).toBeCloseTo(10, 6);
  });
});
