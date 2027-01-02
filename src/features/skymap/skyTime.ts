// Location-local time formatting for the sky map.
//
// The sky is computed for the selected location, so its clock and rise/set
// times must follow the location's IANA time zone (not the device's). When
// no zone is available — or it is invalid — fall back to the device zone.

function safeFormat(
  format: (timeZone?: string) => string,
  timeZone?: string,
): string {
  if (timeZone) {
    try {
      return format(timeZone);
    } catch {
      // Invalid IANA zone: use the device time zone instead.
    }
  }
  return format(undefined);
}

function zoneOptions(timeZone?: string): Intl.DateTimeFormatOptions {
  return timeZone ? { timeZone } : {};
}

/** YYYY-MM-DD in the given zone, for same-day comparisons. */
export function localDateKey(date: Date, timeZone?: string): string {
  return safeFormat((zone) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      ...zoneOptions(zone),
    }).formatToParts(date);
    const value = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "00";
    return `${value("year")}-${value("month")}-${value("day")}`;
  }, timeZone);
}

/** Clock time ("14:05" or "2:05 PM") in the given zone. */
export function formatClockTime(date: Date, timeZone?: string): string {
  return safeFormat(
    (zone) =>
      date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        ...zoneOptions(zone),
      }),
    timeZone,
  );
}

/** Short date ("Aug 13") in the given zone. */
export function formatDayMonth(date: Date, timeZone?: string): string {
  return safeFormat(
    (zone) =>
      date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
        ...zoneOptions(zone),
      }),
    timeZone,
  );
}

/** Value for a datetime-local input, expressed in the location's zone. */
export function formatDateTimeInput(date: Date, timeZone?: string): string {
  return safeFormat((zone) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      ...zoneOptions(zone),
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "00";
    return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
  }, timeZone);
}

function zoneDateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
  };
}

/**
 * Parse a datetime-local value ("YYYY-MM-DDTHH:mm") as wall time in the
 * location's IANA zone. Falls back to the device zone when the zone is
 * missing or invalid.
 */
export function parseDateTimeInput(
  value: string,
  timeZone?: string,
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }

  if (!timeZone) {
    return new Date(year, month - 1, day, hour, minute, 0, 0);
  }
  try {
    const target = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    let guess = target;
    for (let i = 0; i < 4; i += 1) {
      const parts = zoneDateParts(new Date(guess), timeZone);
      const wall = Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
      );
      const delta = target - wall;
      if (delta === 0) break;
      guess += delta;
    }
    const result = new Date(guess);
    return Number.isNaN(result.getTime()) ? null : result;
  } catch {
    return new Date(year, month - 1, day, hour, minute, 0, 0);
  }
}

/** Time for an event, adding the date when it is not the same local day. */
export function formatEventTime(
  date: Date,
  now: Date,
  timeZone?: string,
): string {
  const time = formatClockTime(date, timeZone);
  if (localDateKey(date, timeZone) === localDateKey(now, timeZone)) {
    return time;
  }
  return `${formatDayMonth(date, timeZone)}, ${time}`;
}
