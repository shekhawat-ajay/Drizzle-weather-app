import { useMemo, useState } from "react";
import { Body, Illumination, MoonPhase } from "astronomy-engine";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { getMoonPhaseInfo } from "@/utils/astronomy";
import { cn } from "@/utils/cn";

interface DayInfo {
  date: number;
  icon: string;
  iconFallback: string;
  phaseName: string;
  illumination: number;
  isToday: boolean;
  isFullMoon: boolean;
  isNewMoon: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function MoonCalendar() {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const { days, leadBlanks, label, isCurrentMonth } = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const list: DayInfo[] = [];
    let maxIllum = -1;
    let minIllum = 101;
    let maxIdx = 0;
    let minIdx = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      // Noon UTC — phase drifts ~12°/day so exact hour barely matters
      const atNoon = new Date(Date.UTC(viewYear, viewMonth, d, 12));
      const degrees = MoonPhase(atNoon);
      const info = getMoonPhaseInfo(degrees);
      let illumination = 0;
      try {
        illumination = Illumination(Body.Moon, atNoon).phase_fraction * 100;
      } catch { /* ignore */ }
      if (illumination > maxIllum) { maxIllum = illumination; maxIdx = d - 1; }
      if (illumination < minIllum) { minIllum = illumination; minIdx = d - 1; }
      list.push({
        date: d,
        icon: info.icon,
        iconFallback: info.iconFallback,
        phaseName: info.name,
        illumination,
        isToday:
          d === now.getDate() &&
          viewMonth === now.getMonth() &&
          viewYear === now.getFullYear(),
        isFullMoon: false,
        isNewMoon: false,
      });
    }

    if (list[maxIdx]) list[maxIdx]!.isFullMoon = true;
    if (list[minIdx]) list[minIdx]!.isNewMoon = true;

    return {
      days: list,
      leadBlanks: firstDow,
      label: new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
      isCurrentMonth: viewMonth === now.getMonth() && viewYear === now.getFullYear(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const goToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  return (
    <div className="card border border-base-content/10 bg-base-200">
      <div className="card-body gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            icon={CalendarDays}
            label="Moon calendar"
            color="text-primary"
          />
          <div className="mb-3 flex items-center gap-1">
            <button
              onClick={() => shiftMonth(-1)}
              className="btn btn-ghost btn-sm btn-circle"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span
              key={label}
              className="inline-block w-36 shrink-0 text-center text-sm font-semibold whitespace-nowrap"
            >
              {label}
            </span>
            <button
              onClick={() => shiftMonth(1)}
              className="btn btn-ghost btn-sm btn-circle"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
            <button
              onClick={goToday}
              aria-hidden={isCurrentMonth || undefined}
              tabIndex={isCurrentMonth ? -1 : undefined}
              className={`btn btn-ghost btn-sm ${isCurrentMonth ? "invisible pointer-events-none" : ""}`}
            >
              Today
            </button>
          </div>
        </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <p key={w} className="text-base-content/60 text-xs font-semibold uppercase py-1">
            {w}
          </p>
        ))}
        {/* Always render a 6-week (42-slot) grid. Fixed-height slots and a
            reserved phase-badge row keep every month the same size, so
            changing months never resizes rows or moves the page below. */}
        {Array.from({ length: 42 }, (_, slot) => {
          const d = days[slot - leadBlanks];
          if (!d) {
            return (
              <div
                key={`${viewYear}-${viewMonth}-${slot}`}
                aria-hidden="true"
                className="min-h-[98px] rounded-field sm:min-h-[112px]"
              />
            );
          }
          const special = d.isFullMoon || d.isNewMoon;
          return (
            <div
              key={`${viewYear}-${viewMonth}-${slot}`}
              title={`${d.phaseName}, ${Math.round(d.illumination)}% illuminated`}
              className={cn(
                "flex min-h-[98px] min-w-0 flex-col items-center overflow-hidden rounded-field border px-1 py-2 transition-colors sm:min-h-[112px]",
                d.isToday
                  ? "border-primary/40 bg-primary/10"
                  : "border-base-content/5 bg-base-300",
              )}
            >
              <span
                className={cn(
                  "w-full text-center text-xs tabular-nums",
                  d.isToday ? "font-bold text-primary" : "text-base-content/60",
                )}
              >
                {d.date}
              </span>
              <img
                loading="lazy"
                src={d.icon}
                alt={d.phaseName}
                className="my-1 size-7 rounded-full object-cover sm:size-8"
                onError={(e) => {
                  e.currentTarget.src = d.iconFallback;
                }}
              />
              <span className="text-base-content/60 w-full text-center font-mono text-xs tabular-nums">
                {Math.round(d.illumination)}%
              </span>
              <span
                className="mt-1.5 flex h-1.5 w-full items-center justify-center sm:mt-1 sm:h-[18px]"
                aria-hidden="true"
              >
                {d.isFullMoon ? (
                  <span className="badge badge-accent badge-sm hidden sm:inline-flex">
                    Full
                  </span>
                ) : d.isNewMoon ? (
                  <span className="badge badge-ghost badge-sm hidden sm:inline-flex">
                    New
                  </span>
                ) : null}
                {d.isFullMoon ? (
                  <span className="bg-accent h-1.5 w-1.5 shrink-0 rounded-full sm:hidden" />
                ) : d.isNewMoon ? (
                  <span className="bg-base-content/40 h-1.5 w-1.5 shrink-0 rounded-full sm:hidden" />
                ) : null}
              </span>
              {special ? (
                <span className="sr-only">
                  {d.isFullMoon ? "Full moon" : "New moon"}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="mt-3 flex items-center gap-3 text-xs text-base-content/60">
        <span className="flex items-center gap-1">
          <span className="badge badge-accent badge-sm">Full</span> full moon day
        </span>
        <span className="flex items-center gap-1">
          <span className="badge badge-ghost badge-sm">New</span> new moon day
        </span>
      </p>
      </div>
    </div>
  );
}
