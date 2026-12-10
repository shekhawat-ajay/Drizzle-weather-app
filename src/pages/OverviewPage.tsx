import { useOutletContext } from "react-router";
import { Globe } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CelestialTable from "@/components/astronomy/CelestialTable";
import NightSky from "@/components/astronomy/NightSky";
import TonightStrip from "@/components/astronomy/TonightStrip";
import VisibleTonight from "@/components/astronomy/VisibleTonight";
import type { AstronomyOutletContext } from "@/pages/AstronomyPage";

export default function OverviewPage() {
  const { tz, astronomyData, celestialData } =
    useOutletContext<AstronomyOutletContext>();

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

      {/* Night sky — 24 h forecast + 7-night outlook */}
      <div className="col-span-12">
        <NightSky />
      </div>
    </div>
  );
}

