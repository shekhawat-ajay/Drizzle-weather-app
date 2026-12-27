import { Link, useOutletContext } from "react-router";
import { CalendarDays } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import UpcomingCalendar from "@/components/astronomy/UpcomingCalendar";
import useUpcomingEvents from "@/hooks/astronomy/useUpcomingEvents";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

function CalendarSkeleton() {
  // Mirrors the loaded calendar: lead strip, year cards grouped by month, and
  // the local-times footnote. Row counts and heights come from the loaded UI
  // so the calendar does not jump when events resolve.
  const years = [
    { months: [2, 3, 2, 2, 3, 2, 2, 3, 3, 3] },
    { months: [2, 2] },
    { months: [1] },
  ];
  return (
    <>
      <p className="sr-only">Loading upcoming events…</p>
      <div className="space-y-3" aria-hidden="true">
        <div className="card border-base-content/10 bg-base-200 border">
          <div className="card-body p-4 sm:p-5">
            <div className="bg-base-300 rounded-field flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0 flex-1">
                <div className="skeleton h-4 w-24 rounded" />
                <div className="skeleton mt-1.5 h-6 w-2/3 rounded" />
                <div className="skeleton mt-1 h-[22.8px] w-full rounded" />
                <div className="skeleton mt-2 h-4 w-52 rounded" />
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
                <div className="skeleton h-[17.5px] w-20 rounded-full" />
                <div className="skeleton h-[17.5px] w-24 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        {years.map((year, yearIndex) => (
          <section
            key={yearIndex}
            className="card border-base-content/10 bg-base-200 border"
          >
            <div className="card-body p-0">
              <div className="border-base-content/10 flex items-baseline justify-between gap-2 border-b px-4 py-3 sm:px-5">
                <div className="skeleton h-7 w-20 rounded" />
                <div className="skeleton h-4 w-16 rounded" />
              </div>
              <div className="px-4 pb-1 sm:px-5">
                {year.months.map((count, monthIndex) => (
                  <div key={monthIndex} className="pt-3 first:pt-4">
                    <h5 className="pb-1">
                      <span className="skeleton block h-4 w-20 rounded" />
                    </h5>
                    <ul>
                      {Array.from({ length: count }, (_, row) => (
                        <li
                          key={row}
                          className="border-base-content/10 flex gap-3 border-t py-[9.75px] min-[370px]:max-[389px]:min-h-[86.5px] max-[369px]:min-h-[90.25px] min-[412px]:py-[9.5px]"
                        >
                          <div className="w-9 shrink-0 pt-0.5">
                            <div className="skeleton mx-auto h-[16.5px] w-7 rounded" />
                            <div className="skeleton mx-auto h-5 w-5 rounded" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <div className="skeleton size-3.5 shrink-0 rounded-full" />
                              <div className="skeleton h-5 min-w-0 flex-1 rounded" />
                              <div className="skeleton h-[17.5px] w-16 shrink-0 rounded-full" />
                            </div>
                            <div className="skeleton mt-0.5 h-[19.5px] w-full rounded" />
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                              <div className="skeleton h-[17.5px] w-12 rounded-full" />
                              <div className="skeleton h-4 w-24 rounded" />
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}

        <div className="px-1">
          <div className="flex h-[19.5px] items-center">
            <div className="skeleton h-4 w-full rounded" />
          </div>
          <div className="flex h-[19.5px] items-center sm:hidden">
            <div className="skeleton h-4 w-full rounded" />
          </div>
        </div>
      </div>
    </>
  );
}

export default function UpcomingPage() {
  const { tz, location, astronomyData } =
    useOutletContext<AstronomyOutletContext>();
  const { nextSeason, upcomingEclipses } = astronomyData;
  const { events } = useUpcomingEvents({
    nextSeason,
    upcomingEclipses,
    tz,
    latitude: location.latitude,
  });

  return (
    <section aria-label="Celestial calendar">
      <SectionHeader
        icon={CalendarDays}
        label="Celestial calendar"
        color="text-primary"
      />

      <div aria-busy={!events}>
        {!events ? (
          <CalendarSkeleton />
        ) : events.length === 0 ? (
          <div className="card border-base-content/10 bg-base-200 border">
            <div className="card-body items-center p-6 text-center">
              <p className="text-base-content/70 text-sm">No upcoming events.</p>
              <Link
                to="/astronomy/overview"
                className="btn btn-ghost mt-1 min-h-11"
              >
                Back to overview
              </Link>
            </div>
          </div>
        ) : (
          <UpcomingCalendar events={events} tz={tz} />
        )}
      </div>
    </section>
  );
}
