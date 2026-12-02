import { describe, expect, it } from "vitest";
import {
  advanceTimeOffset,
  clampTimeOffset,
  formatTimeOffset,
  PLAY_STEP_MINUTES,
  TIME_RANGE_MINUTES,
} from "./timeTravel";

describe("time travel helpers", () => {
  it("clamps offsets to the ±7-day scrubber range", () => {
    expect(clampTimeOffset(TIME_RANGE_MINUTES + 1)).toBe(TIME_RANGE_MINUTES);
    expect(clampTimeOffset(-TIME_RANGE_MINUTES - 1)).toBe(-TIME_RANGE_MINUTES);
    expect(clampTimeOffset(Number.NaN)).toBe(0);
  });

  it("advances one play tick and stops at the end", () => {
    expect(advanceTimeOffset(0)).toBe(PLAY_STEP_MINUTES);
    expect(advanceTimeOffset(TIME_RANGE_MINUTES)).toBe(TIME_RANGE_MINUTES);
  });

  it("labels offsets compactly", () => {
    expect(formatTimeOffset(0)).toBe("Now");
    expect(formatTimeOffset(45)).toBe("+45m");
    expect(formatTimeOffset(-90)).toBe("−1h 30m");
    expect(formatTimeOffset(24 * 60)).toBe("+1d");
    expect(formatTimeOffset(24 * 60 + 60)).toBe("+1d 1h");
  });
});
