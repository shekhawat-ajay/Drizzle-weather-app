import { X } from "lucide-react";
import type { SkyObjectDetails } from "./objectDetails";

interface SkyObjectCardProps {
  details: SkyObjectDetails;
  onClose: () => void;
}

export default function SkyObjectCard({
  details,
  onClose,
}: SkyObjectCardProps) {
  return (
    <section
      aria-label={`Details for ${details.name}`}
      className="card pointer-events-auto max-h-[55vh] overflow-y-auto border border-base-content/10 bg-base-200 text-base-content shadow-2xl"
    >
      <div className="card-body gap-0 p-0">
        <header className="flex items-start justify-between gap-3 border-b border-base-content/10 px-3 py-2.5">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-wider text-accent">
              {details.subtitle}
            </p>
            <h3 className="truncate text-sm font-semibold">{details.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close object details"
            className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-base-content/60 transition-colors hover:bg-base-content/10 hover:text-base-content"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex items-center gap-2 px-3 pt-2">
          <span
            className={`badge badge-sm ${
              details.aboveHorizon
                ? "badge-success badge-outline"
                : "badge-ghost"
            }`}
          >
            {details.aboveHorizon ? "Above horizon" : "Below horizon"}
          </span>
        </div>

        <p className="px-3 pt-2 text-xs leading-relaxed text-base-content/70">
          {details.description}
        </p>

        {details.rows.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3 pt-2.5 text-xs">
            {details.rows.map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-baseline justify-between gap-2"
              >
                <dt className="shrink-0 text-base-content/60">{row.label}</dt>
                <dd className="truncate text-right font-mono text-xs text-base-content">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-base-content/10 px-3 py-2.5 text-xs">
          <div>
            <p className="text-xs uppercase tracking-wider text-base-content/60">
              Next rise
            </p>
            <p className="font-mono text-accent">{details.riseLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-base-content/60">
              Next set
            </p>
            <p className="font-mono text-base-content">{details.setLabel}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
