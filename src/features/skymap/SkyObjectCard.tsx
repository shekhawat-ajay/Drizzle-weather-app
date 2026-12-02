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
      className="pointer-events-auto max-h-[55vh] overflow-y-auto rounded-xl border border-amber-200/15 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      <header className="flex items-start justify-between gap-3 border-b border-white/5 px-3 py-2.5">
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-amber-300/80">
            {details.subtitle}
          </p>
          <h3 className="truncate text-sm font-semibold">{details.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close object details"
          className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="flex items-center gap-2 px-3 pt-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium ${
            details.aboveHorizon
              ? "bg-emerald-400/10 text-emerald-300/90"
              : "bg-slate-500/15 text-slate-400"
          }`}
        >
          <span
            className={`h-1 w-1 rounded-full ${
              details.aboveHorizon ? "bg-emerald-400" : "bg-slate-500"
            }`}
          />
          {details.aboveHorizon ? "Above horizon" : "Below horizon"}
        </span>
      </div>

      <p className="px-3 pt-2 text-[11px] leading-relaxed text-slate-300/80">
        {details.description}
      </p>

      {details.rows.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3 pt-2.5 text-[11px]">
          {details.rows.map((row) => (
            <div
              key={row.label}
              className="flex min-w-0 items-baseline justify-between gap-2"
            >
              <dt className="shrink-0 text-slate-400/75">{row.label}</dt>
              <dd className="truncate text-right font-mono text-[10px] text-slate-200/90">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/5 px-3 py-2.5 text-[11px]">
        <div>
          <p className="text-[9px] uppercase tracking-wider text-slate-400/70">
            Next rise
          </p>
          <p className="font-mono text-amber-200/90">{details.riseLabel}</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-slate-400/70">
            Next set
          </p>
          <p className="font-mono text-slate-200/90">{details.setLabel}</p>
        </div>
      </div>
    </section>
  );
}
