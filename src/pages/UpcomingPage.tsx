import { Link, useOutletContext } from "react-router";
import { CalendarDays } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import UpcomingCalendar from "@/components/astronomy/UpcomingCalendar";
import useUpcomingEvents from "@/hooks/astronomy/useUpcomingEvents";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

function CalendarSkeleton() {
  return (
    <>
      <p className="sr-only">Loading upcoming events…</p>
      <div
        className="card border-base-content/10 bg-base-200 border"
        aria-hidden="true"
      >
        <div className="card-body gap-4 p-4 sm:p-5">
          <div className="skeleton rounded-field h-40" />
          <div className="space-y-4">
            {Array.from({ length: 2 }, (_, group) => (
              <div key={group}>
                <div className="skeleton mb-2 h-3 w-24 rounded" />
                <div className="space-y-3">
                  {Array.from({ length: 4 }, (_, row) => (
                    <div key={row} className="skeleton rounded-field h-14" />
                  ))}
                </div>
              </div>
            ))}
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
