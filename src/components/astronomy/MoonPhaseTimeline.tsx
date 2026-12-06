import { Moon } from "lucide-react";
import { fmtShortDate } from "@/utils/formatters";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import type { MoonPhaseEvent } from "@/types/astronomy";

interface MoonPhaseTimelineProps {
  phases: MoonPhaseEvent[];
}

export default function MoonPhaseTimeline({
  phases,
}: MoonPhaseTimelineProps) {
  return (
    <section className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-3 p-4 sm:p-5">
        <SectionHeader
          icon={Moon}
          label="Upcoming phases"
          color="text-primary"
        />
        <ul className="divide-base-content/10 divide-y">
          {phases.map((p) => (
            <li
              key={`${p.phaseName}-${p.time}`}
              className="flex min-w-0 items-center gap-3 py-2.5"
            >
              <img
                src={p.icon}
                alt={p.phaseName}
                className="size-9 shrink-0 rounded-full object-cover"
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.src = p.iconFallback;
                }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-base-content truncate text-sm font-medium">
                  {p.phaseName}
                </p>
                <p className="text-base-content/60 font-mono text-xs tabular-nums">
                  {fmtShortDate(p.time)} ·{" "}
                  {Math.round(p.illuminationPercent)}%
                </p>
                {p.isSupermoon || p.lunarEclipse ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {p.isSupermoon ? (
                      <span className="badge badge-sm badge-accent">
                        Supermoon
                      </span>
                    ) : null}
                    {p.lunarEclipse ? (
                      <span className="badge badge-sm badge-error badge-outline capitalize">
                        {p.lunarEclipse} eclipse
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <span className="shrink-0">
                <CountdownBadge target={p.time} className="badge-ghost" />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
