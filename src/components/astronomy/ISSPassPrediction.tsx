import { useEffect, useMemo, useState } from "react";
import { fmtAzimuth, fmtTime, fmtShortDate } from "@/utils/formatters";
import { Clock, Eye, Satellite } from "lucide-react";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { predictISSPasses, type ISSPass } from "@/utils/issPredict";

const skyLabel = (sunAlt: number) =>
  sunAlt < -12
    ? "Night"
    : sunAlt < -6
      ? "Twilight"
      : sunAlt < 0
        ? "Dusk"
        : "Daylight";

export default function ISSPassPrediction({
  latitude,
  longitude,
  timezone,
  elevationM = 0,
}: {
  latitude: number;
  longitude: number;
  timezone?: string | undefined;
  elevationM?: number;
}) {
  const [passes, setPasses] = useState<ISSPass[] | null>(null);
  const [tleAge, setTleAge] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPasses(null);
    setError(null);
    predictISSPasses(latitude, longitude, 7, 60, 10, elevationM)
      .then(({ passes, tleAge }) => {
        if (cancelled) return;
        setPasses(passes);
        setTleAge(tleAge);
      })
      .catch(() => {
        if (!cancelled)
          setError("Prediction failed: TLE unavailable. Check connection.");
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, elevationM]);

  // Hooks must run before any early return, otherwise React error #310
  // (more hooks after passes loads than during skeleton).
  const nextVisible = useMemo(
    () => passes?.find((p) => p.visible) ?? null,
    [passes],
  );

  const header = (
    <SectionHeader
      icon={Satellite}
      label="Passes: next 7 days"
      color="text-primary"
      trailing={
        passes ? (
          <span className="text-base-content/60 text-xs">
            {passes.filter((p) => p.visible).length} visible
          </span>
        ) : null
      }
    />
  );

  if (error) {
    return (
      <section aria-label="ISS passes">
        {header}
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body gap-2 p-4 sm:p-5">
            <p className="text-base-content/60 flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
              <Satellite size={14} />
              Pass prediction
            </p>
            <p className="text-base-content/70 text-sm">{error}</p>
          </div>
        </div>
      </section>
    );
  }

  if (passes === null) {
    return (
      <section aria-label="ISS passes">
        {header}
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body gap-3 p-4 sm:p-5">
            <div className="skeleton h-16 w-full" />
            <p className="text-base-content/60 flex items-center gap-1.5 text-xs">
              <Clock size={12} />
              Propagating orbit (SGP4), this takes a moment.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (passes.length === 0) {
    return (
      <section aria-label="ISS passes">
        {header}
        <div className="card border border-base-content/10 bg-base-200">
          <div className="card-body gap-2 p-4 sm:p-5">
            <p className="text-base-content/70 text-sm">
              No passes above 10° elevation in the next 7 days.
            </p>
            <p className="text-base-content/60 text-xs">
              TLE {tleAge}. High-latitude locations see fewer passes.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const next = passes[0]!;

  return (
    <section aria-label="ISS passes" className="space-y-3">
      {header}

      {nextVisible && nextVisible.startMs !== next.startMs ? (
        <div className="card border border-primary/20 bg-primary/10">
          <div className="card-body gap-2 p-4 sm:p-5">
            <div className="text-primary flex flex-wrap items-center gap-2">
              <Eye size={14} />
              <span className="text-xs font-semibold tracking-wider uppercase">
                Next visible pass
              </span>
              <span className="badge badge-sm badge-primary">Naked eye</span>
              <span className="ml-auto">
                <CountdownBadge
                  target={new Date(nextVisible.startMs)}
                  className="badge-primary"
                />
              </span>
            </div>
            <p className="font-mono text-sm font-semibold tabular-nums">
              {fmtTime(new Date(nextVisible.startMs), timezone)} ·{" "}
              {fmtShortDate(new Date(nextVisible.startMs))}
              <span className="text-base-content/60 font-normal">
                {" "}
                · {nextVisible.maxElevDeg}° elev · {nextVisible.durationMin}{" "}
                min · {fmtAzimuth(nextVisible.startAzDeg)} to{" "}
                {fmtAzimuth(nextVisible.endAzDeg)}
              </span>
            </p>
          </div>
        </div>
      ) : null}

      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Eye size={14} className="text-primary" />
            <span className="text-primary text-xs font-semibold tracking-wider uppercase">
              Next pass
            </span>
            {next.visible ? (
              <span className="badge badge-sm badge-primary">Visible</span>
            ) : (
              <span className="badge badge-sm">Low or daylight</span>
            )}
            <span className="ml-auto">
              <CountdownBadge
                target={new Date(next.startMs)}
                className={next.visible ? "badge-primary" : "badge-ghost"}
              />
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-base-content/60 text-xs">Rises</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {fmtTime(new Date(next.startMs), timezone)}
              </dd>
              <dd className="text-base-content/60 text-xs">
                {fmtShortDate(new Date(next.startMs))}
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Ends</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {fmtTime(new Date(next.endMs), timezone)}
              </dd>
              <dd className="text-base-content/60 text-xs">
                {fmtShortDate(new Date(next.endMs))}
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Max elevation</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {next.maxElevDeg}°
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Duration</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {next.durationMin} min
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Direction</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {fmtAzimuth(next.startAzDeg)} to {fmtAzimuth(next.endAzDeg)}
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Closest</dt>
              <dd className="font-mono font-semibold tabular-nums">
                {next.closestKm} km
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">Sky at peak</dt>
              <dd className="text-sm font-medium">
                {skyLabel(next.observerSunAlt)} ({next.observerSunAlt}°)
              </dd>
            </div>
            <div>
              <dt className="text-base-content/60 text-xs">ISS sunlight</dt>
              <dd
                className={`text-sm font-medium ${next.issSunlit ? "text-primary" : "text-base-content/60"}`}
              >
                {next.issSunlit ? "Sunlit, reflects light" : "In Earth's shadow"}
              </dd>
            </div>
          </dl>

          <p className="text-base-content/60 text-xs leading-relaxed">
            {next.visible
              ? "Look up: dark sky and a sunlit station make this pass naked-eye visible."
              : next.issSunlit
                ? "Station is sunlit but your sky is bright. Try a night pass below."
                : "Station is in Earth's shadow for this pass, so it is not visible."}{" "}
            TLE {tleAge}.
          </p>
        </div>
      </div>

      <div className="card border border-base-content/10 bg-base-200">
        <div className="card-body gap-3 p-4 sm:p-5">
          <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
            All passes this week
          </p>

          <div className="hidden overflow-x-auto md:block">
            <table className="table table-sm w-full">
              <thead>
                <tr className="text-base-content/60 text-xs tracking-wider uppercase">
                  <th className="font-medium">Date</th>
                  <th className="font-medium">Start</th>
                  <th className="font-medium">End</th>
                  <th className="text-right font-medium">Max elev</th>
                  <th className="font-medium">Direction</th>
                  <th className="font-medium">Sky</th>
                  <th className="text-right font-medium">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-base-content/5 divide-y">
                {passes.map((p, idx) => (
                  <tr
                    key={p.startMs}
                    className={
                      idx === 0
                        ? "bg-primary/5 font-semibold"
                        : p.visible
                          ? "text-primary"
                          : ""
                    }
                  >
                    <td className="whitespace-nowrap">
                      {fmtShortDate(new Date(p.startMs))}
                    </td>
                    <td className="font-mono text-xs tabular-nums">
                      {fmtTime(new Date(p.startMs), timezone)}
                    </td>
                    <td className="font-mono text-xs tabular-nums">
                      {fmtTime(new Date(p.endMs), timezone)}
                    </td>
                    <td className="text-right font-mono text-xs tabular-nums">
                      {p.maxElevDeg}°
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {fmtAzimuth(p.startAzDeg)} to {fmtAzimuth(p.endAzDeg)}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {skyLabel(p.observerSunAlt)}
                    </td>
                    <td className="text-right font-mono text-xs tabular-nums">
                      {p.durationMin} min
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="divide-base-content/10 divide-y md:hidden">
            {passes.map((p, idx) => (
              <div
                key={p.startMs}
                className={`py-3 ${idx === 0 ? "-mx-4 bg-primary/5 px-4 sm:-mx-5 sm:px-5" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="font-mono text-sm font-semibold tabular-nums">
                    {fmtShortDate(new Date(p.startMs))} ·{" "}
                    {fmtTime(new Date(p.startMs), timezone)}
                  </dt>
                  <dd>
                    {p.visible ? (
                      <span className="badge badge-sm badge-primary">
                        Visible
                      </span>
                    ) : (
                      <span className="badge badge-sm badge-ghost">
                        {skyLabel(p.observerSunAlt)}
                      </span>
                    )}
                  </dd>
                </div>
                <dd className="mt-2 grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-base-content/60 text-xs">Max elev</p>
                    <p className="font-mono text-xs tabular-nums">
                      {p.maxElevDeg}°
                    </p>
                  </div>
                  <div>
                    <p className="text-base-content/60 text-xs">Duration</p>
                    <p className="font-mono text-xs tabular-nums">
                      {p.durationMin} min
                    </p>
                  </div>
                  <div>
                    <p className="text-base-content/60 text-xs">Direction</p>
                    <p className="font-mono text-xs tabular-nums">
                      {fmtAzimuth(p.startAzDeg)} to {fmtAzimuth(p.endAzDeg)}
                    </p>
                  </div>
                </dd>
              </div>
            ))}
          </dl>

          <p className="text-base-content/60 text-xs leading-relaxed">
            SGP4 propagation from CelesTrak TLE · elevation ≥10° · visible means
            dark sky plus a sunlit station.
          </p>
        </div>
      </div>
    </section>
  );
}
