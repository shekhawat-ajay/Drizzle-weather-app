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
