/**
 * Resolve today's index in the location timezone.
 * Falls back to 0 when the API window starts today or the match is missing,
 * which keeps "today" values on the first row rather than tomorrow's.
 */
export default function getTodayIndex(
  times: string[] | undefined,
  timezone: string,
): number {
  if (!times?.length) return 0;
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const index = times.indexOf(todayStr);
  return index >= 0 ? index : 0;
}
