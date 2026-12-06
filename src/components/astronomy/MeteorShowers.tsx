import { Sparkles, Zap, Gauge, MapPin } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import { getNextShowers } from "@/data/meteorShowers";
import { fmtShortDate } from "@/utils/formatters";

export default function MeteorShowers() {
  const upcoming = getNextShowers(3);

  return (
    <section aria-label="Meteor showers next up">
      <SectionHeader icon={Sparkles} label="Meteor showers: next up" color="text-accent" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {upcoming.map(({ shower, peakDate, active }) => (
          <article
            key={shower.name}
            className={`card border ${active ? "border-accent/20 bg-accent/10" : "border-base-content/10 bg-base-200"}`}
          >
            <div className="card-body gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className={`rounded-lg p-2 ${active ? "bg-accent/20 text-accent" : "bg-base-content/5 text-base-content/60"}`}>
                    <Sparkles size={16} aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="text-base-content text-sm font-semibold leading-tight">{shower.name}</h4>
                    <p className="text-base-content/60 text-xs">{shower.parent}</p>
                  </div>
                </div>
                {active ? <span className="badge badge-sm badge-accent">Active</span> : null}
              </div>

              <p className="text-base-content/60 line-clamp-2 text-xs leading-relaxed">{shower.description}</p>

              <div className="text-base-content/70 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <Gauge size={12} className="text-accent" aria-hidden="true" />
                  <span>ZHR {shower.zhr}</span>
                  <span className="text-base-content/60">·</span>
                  <span className="flex items-center gap-1"><Zap size={12} aria-hidden="true" />{shower.velocityKms} km/s</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin size={12} className="text-primary" aria-hidden="true" />
                  <span>Radiant {shower.radiant}</span>
                </div>
                <p className="text-base-content/60">Active {shower.activeStart} to {shower.activeEnd}</p>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-base-content text-sm font-medium">Peak {fmtShortDate(peakDate)}</p>
                <CountdownBadge target={peakDate} className={active ? "badge-accent" : "badge-ghost"} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
