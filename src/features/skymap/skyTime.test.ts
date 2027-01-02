import { describe, expect, it } from "vitest";
import {
  formatClockTime,
  formatDateTimeInput,
  formatDayMonth,
  formatEventTime,
  localDateKey,
  parseDateTimeInput,
} from "./skyTime";

describe("localDateKey", () => {
  it("uses the location's calendar day rather than UTC", () => {
    const instant = new Date("2026-06-21T23:30:00Z");
    expect(localDateKey(instant, "UTC")).toBe("2026-06-21");
    expect(localDateKey(instant, "Asia/Kolkata")).toBe("2026-06-22");
    expect(localDateKey(instant, "America/New_York")).toBe("2026-06-21");
  });

  it("handles half-hour and 45-minute offset zones", () => {
    const instant = new Date("2026-06-21T18:20:00Z");
    expect(localDateKey(instant, "Asia/Kolkata")).toBe("2026-06-21");
    expect(localDateKey(instant, "Asia/Kolkata")).toBe(
      localDateKey(new Date("2026-06-21T18:29:59Z"), "Asia/Kolkata"),
    );
    expect(localDateKey(instant, "Asia/Kathmandu")).toBe("2026-06-22");
    expect(localDateKey(new Date("2026-06-21T18:20:00Z"), "Pacific/Chatham")).toBe(
      "2026-06-22",
    );
  });

  it("respects DST transitions", () => {
    // US DST starts 2026-03-08 at 07:00 UTC.
    const before = new Date("2026-03-08T06:30:00Z");
    const after = new Date("2026-03-08T07:30:00Z");
    expect(localDateKey(before, "America/New_York")).toBe("2026-03-08");
    expect(localDateKey(after, "America/New_York")).toBe("2026-03-08");
    expect(formatEventTime(after, before, "America/New_York")).toContain(
      "3:30",
    );
    expect(formatEventTime(before, before, "America/New_York")).toContain(
      "1:30",
    );
  });

  it("falls back to the device zone for an invalid zone", () => {
    const instant = new Date("2026-06-21T23:30:00Z");
    expect(localDateKey(instant, "Not/AZone")).toBe(localDateKey(instant));
  });
});

describe("clock and day formatting", () => {
  it("formats the clock time in the selected zone", () => {
    const instant = new Date("2026-06-21T18:15:00Z");
    expect(formatClockTime(instant, "UTC")).toMatch(/18:15|6:15/);
    expect(formatClockTime(instant, "Asia/Kolkata")).toContain("11:45");
    expect(formatClockTime(instant, "Asia/Kolkata")).not.toBe(
      formatClockTime(instant, "UTC"),
    );
  });

  it("formats the calendar day in the selected zone", () => {
    const instant = new Date("2026-06-21T23:30:00Z");
    expect(formatDayMonth(instant, "UTC")).toContain("21");
    expect(formatDayMonth(instant, "Asia/Kolkata")).toContain("22");
    expect(formatDayMonth(instant, "Asia/Kolkata")).toContain("Jun");
  });

  it("does not throw for an invalid zone", () => {
    const instant = new Date("2026-06-21T23:30:00Z");
    expect(() => formatClockTime(instant, "Not/AZone")).not.toThrow();
    expect(() => formatDayMonth(instant, "Not/AZone")).not.toThrow();
  });
});

describe("formatEventTime", () => {
  it("shows only the clock time when the local day matches", () => {
    const now = new Date("2026-06-21T18:10:00Z"); // 23:40 IST
    const event = new Date("2026-06-21T18:35:00Z"); // 00:05 IST next day
    expect(formatEventTime(event, now, "Asia/Kolkata")).toContain(",");
    expect(formatEventTime(event, now, "Asia/Kolkata")).toContain("22");
    // Same two instants are the same UTC day.
    expect(formatEventTime(event, now, "UTC")).not.toContain(",");
  });

  it("adds the date for an event on another day", () => {
    const now = new Date("2026-01-15T22:00:00Z");
    const event = new Date("2026-01-16T05:00:00Z");
    expect(formatEventTime(event, now, "UTC")).toContain(",");
    expect(formatEventTime(event, now, "UTC")).toContain("16");
  });
});

describe("datetime-local conversion", () => {
  it("formats the wall time in the selected location zone", () => {
    const instant = new Date("2026-06-21T18:15:00Z");
    expect(formatDateTimeInput(instant, "UTC")).toBe("2026-06-21T18:15");
    expect(formatDateTimeInput(instant, "Asia/Kolkata")).toBe(
      "2026-06-21T23:45",
    );
    expect(formatDateTimeInput(instant, "Asia/Kathmandu")).toBe(
      "2026-06-22T00:00",
    );
  });

  it("round-trips a wall time in a non-UTC zone", () => {
    const instant = new Date("2026-06-21T18:15:00Z");
    const value = formatDateTimeInput(instant, "Asia/Kolkata");
    const parsed = parseDateTimeInput(value, "Asia/Kolkata");
    expect(parsed?.getTime()).toBe(instant.getTime());
    expect(formatDateTimeInput(parsed!, "Asia/Kolkata")).toBe(value);
  });

  it("handles DST boundaries in the location zone", () => {
    const afterStart = new Date("2026-03-08T07:30:00Z");
    expect(formatDateTimeInput(afterStart, "America/New_York")).toBe(
      "2026-03-08T03:30",
    );
    const parsed = parseDateTimeInput("2026-03-08T03:30", "America/New_York");
    expect(parsed?.getTime()).toBe(afterStart.getTime());
    const beforeStart = parseDateTimeInput(
      "2026-03-08T01:30",
      "America/New_York",
    );
    expect(beforeStart?.toISOString()).toBe("2026-03-08T06:30:00.000Z");
  });

  it("falls back to the device zone without a valid zone", () => {
    const local = parseDateTimeInput("2026-06-21T18:15");
    expect(local?.getFullYear()).toBe(2026);
    expect(local?.getMonth()).toBe(5);
    expect(local?.getDate()).toBe(21);
    expect(local?.getHours()).toBe(18);
    expect(local?.getMinutes()).toBe(15);
    expect(parseDateTimeInput("not a date")).toBeNull();
    expect(parseDateTimeInput("2026-13-01T10:00", "UTC")).toBeNull();
    expect(parseDateTimeInput("2026-01-01T25:00", "UTC")).toBeNull();
  });
});
