import { useMemo } from "react";
import { CalendarDays, Moon, Sparkles, Sun } from "lucide-react";
import CelestialIcon from "@/components/astronomy/CelestialIcon";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import type {
  UpcomingEvent,
  UpcomingEventStatus,
} from "@/hooks/astronomy/useUpcomingEvents";

const PLURAL = new Intl.PluralRules("en");

const STATUS_BADGE: Record<UpcomingEventStatus["tone"], string> = {
  primary: "badge-primary",
  accent: "badge-accent",
  ghost: "badge-ghost",
};

function countLabel(count: number) {
  return `${count} ${PLURAL.select(count) === "one" ? "event" : "events"}`;
}

function buildFormats(tz: string) {
  const forZone = (timeZone: string) => ({
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone }),
    day: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone }),
    month: new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone,
    }),
    monthKey: new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      timeZone,
    }),
    full: new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone,
    }),
  });
  // Meteor peaks are calendar dates, so they always format in UTC.
  return { local: forZone(tz), utc: forZone("UTC") };
}

type Formats = ReturnType<typeof buildFormats>;
type FormatSet = Formats["local"];

function formatFor(event: UpcomingEvent, formats: Formats): FormatSet {
  return event.dateOnly ? formats.utc : formats.local;
}

function groupByMonth(events: UpcomingEvent[], formats: Formats) {
  const groups: {
    key: string;
    label: string;
    events: UpcomingEvent[];
  }[] = [];
  for (const event of events) {
    const format = formatFor(event, formats);
    const key = format.monthKey.format(event.date);
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = { key, label: format.month.format(event.date), events: [] };
      groups.push(group);
    }
    group.events.push(event);
  }
  return groups;
}

function EventGlyph({
  event,
  className = "",
}: {
  event: UpcomingEvent;
  className?: string;
}) {
  if (event.kind === "planet" && event.planet) {
    return (
      <span aria-hidden="true" className={`shrink-0 ${className}`}>
        <CelestialIcon name={event.planet} size={14} />
      </span>
    );
  }

  const Icon =
    event.kind === "meteor"
      ? Sparkles
      : event.kind === "season"
        ? CalendarDays
        : event.kind === "solar"
          ? Sun
          : Moon;

  return (
    <Icon size={14} className={`shrink-0 ${className}`} aria-hidden="true" />
  );
}

function ToneBadge({ status }: { status: UpcomingEventStatus }) {
  return (
    <span className={`badge badge-sm ${STATUS_BADGE[status.tone]}`}>
      {status.label}
    </span>
  );
}

function LeadStrip({
  event,
  formats,
}: {
  event: UpcomingEvent;
  formats: Formats;
}) {
  const format = formatFor(event, formats);
  return (
    <div className="bg-base-300 rounded-field flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        <p className="text-base-content/60 flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase">
          <EventGlyph event={event} className="text-primary" />
          Next up
        </p>
        <h4 className="text-base-content mt-1.5 text-base font-semibold">
          {event.title}
        </h4>
        <p className="text-base-content/70 mt-1 text-sm leading-relaxed">
          {event.detail}
        </p>
        <p className="text-base-content/60 mt-2 text-xs">
          {[format.full.format(event.date), ...event.meta].join(" · ")}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
        <CountdownBadge
          target={event.date}
          className="badge-primary badge-outline"
        />
        {event.status ? <ToneBadge status={event.status} /> : null}
      </div>
    </div>
  );
}

function YearCard({
  year,
  count,
  months,
  formats,
}: {
  year: string;
  count: number;
  months: { key: string; label: string; events: UpcomingEvent[] }[];
  formats: Formats;
}) {
  return (
    <section className="card border-base-content/10 bg-base-200 border">
      <div className="card-body p-0">
        <div className="border-base-content/10 flex items-baseline justify-between gap-2 border-b px-4 py-3 sm:px-5">
          <h4 className="text-base-content font-mono text-lg font-semibold tabular-nums">
            {year}
          </h4>
          <span className="text-base-content/60 text-xs">
            {countLabel(count)}
          </span>
        </div>

        <div className="px-4 pb-1 sm:px-5">
          {months.map((month) => (
            <div key={month.key} className="pt-3 first:pt-4">
              <h5 className="text-base-content/60 pb-1 text-xs font-medium tracking-wider uppercase">
                {month.label.replace(/\s+\d{4}$/, "")}
              </h5>
              <ul>
                {month.events.map((event) => {
                  const format = formatFor(event, formats);
                  return (
                    <li
                      key={event.id}
                      className="border-base-content/10 flex gap-3 border-t py-2.5"
                    >
                      <div className="w-9 shrink-0 pt-0.5 text-center">
                        <p className="text-base-content/60 text-[11px] font-medium uppercase">
                          {format.weekday.format(event.date)}
                        </p>
                        <p className="text-base-content font-mono text-sm font-semibold tabular-nums">
                          {format.day.format(event.date)}
                        </p>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <EventGlyph
                            event={event}
                            className="text-base-content/60"
                          />
                          <p className="text-base-content min-w-0 flex-1 text-sm font-semibold">
                            {event.title}
                          </p>
                          <CountdownBadge
                            target={event.date}
                            className="badge-ghost shrink-0 whitespace-nowrap"
                          />
                        </div>
                        <p className="text-base-content/70 mt-0.5 text-xs leading-relaxed">
                          {event.detail}
                        </p>
                        {event.status || event.meta.length > 0 ? (
                          <div className="text-base-content/60 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            {event.status ? (
                              <ToneBadge status={event.status} />
                            ) : null}
                            {event.meta.length > 0 ? (
                              <span>{event.meta.join(" · ")}</span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function UpcomingCalendar({
  events,
  tz,
}: {
  events: UpcomingEvent[];
  tz: string;
}) {
  const formats = useMemo(() => buildFormats(tz), [tz]);
  const [lead, ...rest] = events;
  if (!lead) return null;

  const months = groupByMonth(rest, formats);
  const years: {
    year: string;
    count: number;
    months: typeof months;
  }[] = [];

  for (const month of months) {
    const year = month.key.slice(0, 4);
    let bucket = years.find((item) => item.year === year);
    if (!bucket) {
      bucket = { year, count: 0, months: [] };
      years.push(bucket);
    }
    bucket.months.push(month);
    bucket.count += month.events.length;
  }

  return (
    <div className="space-y-3">
      <div className="card border-base-content/10 bg-base-200 border">
        <div className="card-body p-4 sm:p-5">
          <LeadStrip event={lead} formats={formats} />
        </div>
      </div>

      {years.map((bucket) => (
        <YearCard
          key={bucket.year}
          year={bucket.year}
          count={bucket.count}
          months={bucket.months}
          formats={formats}
        />
      ))}

      <p className="text-base-content/60 px-1 text-xs leading-relaxed">
        Times are local. Eclipse badges show visibility here. ZHR is an ideal
        rate, not a forecast.
      </p>
    </div>
  );
}
