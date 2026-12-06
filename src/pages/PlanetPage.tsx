import { useParams, Navigate, useOutletContext } from "react-router";
import { Star, Sun } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import CelestialIcon from "@/components/astronomy/CelestialIcon";
import PlanetPositionArc from "@/components/astronomy/PlanetPositionArc";
import PlanetNextEvents from "@/components/astronomy/PlanetNextEvents";
import { fmtTime, fmtAzimuth } from "@/utils/formatters";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

const VALID_PLANETS = new Set([
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
]);

const PlanetIcon = (props: { className?: string; size?: number }) => {
  const { planet } = useParams<{ planet: string }>();
  const planetName = planet
    ? planet.charAt(0).toUpperCase() + planet.slice(1).toLowerCase()
    : "";
  return <CelestialIcon name={planetName} {...props} />;
};

export default function PlanetPage() {
  const { planet } = useParams<{ planet: string }>();
  const { tz, astronomyData, celestialData, location, elevationM } =
    useOutletContext<AstronomyOutletContext>();

  // Title case the parameter (e.g., "mars" -> "Mars")
  const planetName = planet
    ? planet.charAt(0).toUpperCase() + planet.slice(1).toLowerCase()
    : "";

  // Validate it's a known planet (excluding Earth/Moon), show 404 for unknown
  if (!VALID_PLANETS.has(planetName)) {
    return <Navigate to="/404" replace />;
  }

  const celestial = celestialData.find((c) => c.body === planetName);
  const positional = astronomyData.planets.find(
    (p) => p.name === planetName,
  );

  if (!celestial || !positional) {
    return (
      <div className="text-base-content/60 p-4 text-center">
        Data unavailable for {planetName}.
      </div>
    );
  }

  const isAbove = celestial.state === "ABOVE";
  const nextEvent = celestial.futureEvent;

  return (
    <section aria-label={`${planetName} overview`} className="space-y-4">
      <div>
        <SectionHeader
          icon={PlanetIcon}
          label={planetName}
          color="text-primary"
        />

        <div className="card border border-primary/15 bg-base-200">
          <div className="card-body gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-3">
              <CelestialIcon name={planetName} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-base-content text-2xl font-semibold tracking-tight">
                  {planetName}
                </p>
                <p className="text-base-content/70 mt-1 text-sm leading-relaxed">
                  {celestial.visibilityNote || "No visibility notes for today."}
                </p>
              </div>
              <span
                className={`badge badge-sm shrink-0 ${isAbove ? "badge-primary" : "badge-ghost"}`}
              >
                {isAbove ? "Above horizon" : "Below horizon"}
              </span>
            </div>

            <dl className="border-base-content/10 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-base-content/60 text-xs">Altitude</dt>
                <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {positional.altitude.toFixed(1)}°
                </dd>
              </div>
              <div>
                <dt className="text-base-content/60 text-xs">Azimuth</dt>
                <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {positional.azimuth.toFixed(0)}°
                </dd>
                <dd className="text-base-content/60 text-xs">
                  {fmtAzimuth(positional.azimuth)}
                </dd>
              </div>
              <div>
                <dt className="text-base-content/60 flex items-center gap-1 text-xs">
                  <Star size={10} />
                  Magnitude
                </dt>
                <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {positional.magnitude.toFixed(1)}
                </dd>
                <dd className="text-base-content/60 text-xs">
                  Lower is brighter
                </dd>
              </div>
              <div>
                <dt className="text-base-content/60 text-xs">
                  Next {nextEvent?.type === "RISE" ? "rise" : "set"}
                </dt>
                <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {nextEvent?.timestamp
                    ? fmtTime(nextEvent.timestamp, tz)
                    : "--"}
                </dd>
                <dd className="mt-1">
                  {nextEvent?.timestamp ? (
                    <CountdownBadge
                      target={nextEvent.timestamp}
                      className="badge-primary"
                    />
                  ) : null}
                </dd>
              </div>
            </dl>

            {celestial.elongation !== null ? (
              <p className="text-base-content/60 flex items-center gap-1.5 border-t border-base-content/10 pt-3 text-xs">
                <Sun size={10} className="text-accent" />
                {celestial.elongation.toFixed(0)}° from the Sun
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <PlanetPositionArc
        planetName={planetName}
        latitude={location.latitude}
        longitude={location.longitude}
        celestial={celestial}
        positional={positional}
        timezone={tz}
        elevationM={elevationM ?? 0}
      />

      <PlanetNextEvents planetName={planetName} />
    </section>
  );
}
