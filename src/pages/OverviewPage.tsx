import { useOutletContext } from "react-router";
import { CalendarDays, Eclipse, Globe } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import AstroCard from "@/components/astronomy/AstroCard";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import CelestialTable from "@/components/astronomy/CelestialTable";
import NightSky from "@/components/astronomy/NightSky";
import PlanetaryEventsTimeline from "@/components/astronomy/PlanetaryEventsTimeline";
import MeteorShowers from "@/components/astronomy/MeteorShowers";
import TonightStrip from "@/components/astronomy/TonightStrip";
import VisibleTonight from "@/components/astronomy/VisibleTonight";
import SevenNightOutlook from "@/components/astronomy/SevenNightOutlook";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";
import type { EclipseEvent } from "@/types/astronomy";

function EclipseCard({
  eclipse,
  kind,
}: {
  eclipse: EclipseEvent | undefined;
  kind: "solar" | "lunar";
}) {
  const label = kind === "solar" ? "Solar" : "Lunar";
  const accent = kind === "solar" ? "accent" : "primary";
  const badgeClass = kind === "solar" ? "badge-accent" : "badge-primary";

  if (!eclipse) {
    return (
      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body items-center justify-center p-5">
          <p className="text-base-content/60 text-sm">
            No upcoming {label.toLowerCase()} eclipse
          </p>
        </div>
      </div>
    );
  }

  return (
    <AstroCard
      icon={Eclipse}
      title={`${label}: ${eclipse.type}`}
      value={eclipse.peak.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}
      sub={eclipse.isLocal ? "Visible locally" : "Not visible locally"}
      badge={
        <CountdownBadge
          target={eclipse.peak}
          className={eclipse.isLocal ? badgeClass : "badge-ghost"}
        />
      }
      accent={eclipse.isLocal ? accent : "muted"}
    />
  );
}

export default function OverviewPage() {
  const { tz, astronomyData, celestialData } = useOutletContext<AstronomyOutletContext>();
  const { nextSeason, upcomingEclipses } = astronomyData;

  const nextSolar = upcomingEclipses.find((e) => e.kind === "solar");
  const nextLunar = upcomingEclipses.find((e) => e.kind === "lunar");

  return (
    <div className="grid grid-cols-12 gap-4">
      {/* Tonight at a glance — chronological strip */}
      <div className="col-span-12">
        <TonightStrip astronomyData={astronomyData} timezone={tz} />
      </div>

      {/* Visible tonight — naked-eye filter */}
      <div className="col-span-12">
        <VisibleTonight astronomyData={astronomyData} celestialData={celestialData} timezone={tz} />
      </div>

      {/* Celestial table — full width card */}
      <div className="col-span-12">
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body gap-3 p-5">
            <SectionHeader icon={Globe} label="Celestial Overview" color="text-primary" />
            <CelestialTable data={astronomyData} celestial={celestialData} timezone={tz} />
          </div>
        </div>
      </div>

      {/* Night Sky — full width */}
      <div className="col-span-12">
        <NightSky />
      </div>

      {/* 7-night outlook — best dark-hour score per night */}
      <div className="col-span-12">
        <SevenNightOutlook />
      </div>

      {/* Upcoming — consolidated: Season + Solar & Lunar eclipses */}
      <div className="col-span-12">
        <section aria-label="Upcoming">
          <SectionHeader
            icon={CalendarDays}
            label="Upcoming"
            color="text-primary"
          />
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AstroCard
              icon={CalendarDays}
              title="Next Season"
              value={nextSeason.name}
              sub={nextSeason.date.toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              badge={
                <CountdownBadge
                  target={nextSeason.date}
                  className="badge-primary"
                />
              }
              info="Equinoxes mark when day and night are roughly equal. Solstices mark the longest and shortest days of the year."
              accent="primary"
            />
            <EclipseCard eclipse={nextSolar} kind="solar" />
            <EclipseCard eclipse={nextLunar} kind="lunar" />
          </div>
        </section>
      </div>

      {/* Planetary Events Timeline */}
      <div className="col-span-12">
        <PlanetaryEventsTimeline />
      </div>

      {/* Meteor Showers */}
      <div className="col-span-12">
        <MeteorShowers />
      </div>
    </div>
  );
}

