import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { fmtAzimuth, fmtTime, fmtShortDate } from "@/utils/formatters";
import { Clock, Eye, Satellite } from "lucide-react";
import CountdownBadge from "@/components/astronomy/CountdownBadge";
import SectionHeader from "@/components/astronomy/SectionHeader";
import { predictISSPasses, type ISSPass } from "@/utils/issPredict";
import { cn } from "@/utils/cn";

const skyLabel = (sunAlt: number) =>
  sunAlt < -12
    ? "Night"
    : sunAlt < -6
      ? "Twilight"
      : sunAlt < 0
        ? "Dusk"
        : "Daylight";

function StatusCard({
  gap = "gap-2",
  children,
}: {
  gap?: string;
  children: ReactNode;
}) {
  return (
    <div className="card border-base-content/10 bg-base-200 border">
      <div className={cn("card-body p-4 sm:p-5", gap)}>{children}</div>
    </div>
  );
}

function NextVisiblePassCard({
  pass,
  timezone,
}: {
  pass: ISSPass;
  timezone: string | undefined;
}) {
  return (
    <div className="card border-primary/20 bg-primary/10 border">
      <div className="card-body gap-2 p-4 sm:p-5">
        <div className="text-primary flex flex-wrap items-center gap-2">
          <Eye size={14} />
          <span className="text-xs font-semibold tracking-wider uppercase">
            Next visible pass
          </span>
          <span className="badge badge-sm badge-primary">Naked eye</span>
          <span className="ml-auto">
            <CountdownBadge
              target={new Date(pass.startMs)}
              className="badge-primary"
            />
          </span>
        </div>
        <p className="font-mono text-sm font-semibold tabular-nums">
          {fmtTime(new Date(pass.startMs), timezone)} ·{" "}
          {fmtShortDate(new Date(pass.startMs))}
          <span className="text-base-content/60 font-normal">
            {" "}
            · {pass.maxElevDeg}° elev · {pass.durationMin} min ·{" "}
            {fmtAzimuth(pass.startAzDeg)} to {fmtAzimuth(pass.endAzDeg)}
          </span>
        </p>
      </div>
    </div>
  );
}

function NextPassCard({
  pass,
  tleAge,
  timezone,
}: {
  pass: ISSPass;
  tleAge: string;
  timezone: string | undefined;
}) {
  const outlook = pass.visible
    ? "Look up: dark sky and a sunlit station make this pass naked-eye visible."
    : pass.issSunlit
      ? "Station is sunlit but your sky is bright. Try a night pass below."
      : "Station is in Earth's shadow for this pass, so it is not visible.";

  return (
    <StatusCard gap="gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Eye size={14} className="text-primary" />
        <span className="text-primary text-xs font-semibold tracking-wider uppercase">
          Next pass
        </span>
        {pass.visible ? (
          <span className="badge badge-sm badge-primary">Visible</span>
        ) : (
          <span className="badge badge-sm">Low or daylight</span>
        )}
        <span className="ml-auto">
          <CountdownBadge
            target={new Date(pass.startMs)}
            className={pass.visible ? "badge-primary" : "badge-ghost"}
          />
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-base-content/60 text-xs">Rises</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {fmtTime(new Date(pass.startMs), timezone)}
          </dd>
          <dd className="text-base-content/60 text-xs">
            {fmtShortDate(new Date(pass.startMs))}
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Ends</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {fmtTime(new Date(pass.endMs), timezone)}
          </dd>
          <dd className="text-base-content/60 text-xs">
            {fmtShortDate(new Date(pass.endMs))}
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Max elevation</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {pass.maxElevDeg}°
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Duration</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {pass.durationMin} min
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Direction</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {fmtAzimuth(pass.startAzDeg)} to {fmtAzimuth(pass.endAzDeg)}
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Closest</dt>
          <dd className="font-mono font-semibold tabular-nums">
            {pass.closestKm} km
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">Sky at peak</dt>
          <dd className="text-sm font-medium">
            {skyLabel(pass.observerSunAlt)} ({pass.observerSunAlt}°)
          </dd>
        </div>
        <div>
          <dt className="text-base-content/60 text-xs">ISS sunlight</dt>
          <dd
            className={`text-sm font-medium ${pass.issSunlit ? "text-primary" : "text-base-content/60"}`}
          >
            {pass.issSunlit ? "Sunlit, reflects light" : "In Earth's shadow"}
          </dd>
        </div>
      </dl>

      <p className="text-base-content/60 text-xs leading-relaxed">
        {outlook} TLE {tleAge}.
      </p>
    </StatusCard>
  );
}

function PassesTable({
  passes,
  timezone,
}: {
  passes: ISSPass[];
  timezone: string | undefined;
}) {
  return (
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
  );
}

function PassesMobileList({
  passes,
  timezone,
}: {
  passes: ISSPass[];
  timezone: string | undefined;
}) {
  return (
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
                <span className="badge badge-sm badge-primary">Visible</span>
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
              <p className="font-mono text-xs tabular-nums">{p.maxElevDeg}°</p>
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
  );
}

function PassWeekCard({
  passes,
  timezone,
}: {
  passes: ISSPass[];
  timezone: string | undefined;
}) {
  return (
    <StatusCard gap="gap-3">
      <p className="text-base-content/60 text-xs font-medium tracking-wider uppercase">
        All passes this week
      </p>

      <PassesTable passes={passes} timezone={timezone} />
      <PassesMobileList passes={passes} timezone={timezone} />

      <p className="text-base-content/60 text-xs leading-relaxed">
        SGP4 propagation from CelesTrak TLE · elevation ≥10° · visible means dark
        sky plus a sunlit station.
      </p>
    </StatusCard>
  );
}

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
        <StatusCard>
          <p className="text-base-content/60 flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
            <Satellite size={14} />
            Pass prediction
          </p>
          <p className="text-base-content/70 text-sm">{error}</p>
        </StatusCard>
      </section>
    );
  }

  if (passes === null) {
    return (
      <section aria-label="ISS passes">
        {header}
        <StatusCard gap="gap-3">
          <div className="skeleton h-16 w-full" />
          <p className="text-base-content/60 flex items-center gap-1.5 text-xs">
            <Clock size={12} />
            Propagating orbit (SGP4), this takes a moment.
          </p>
        </StatusCard>
      </section>
    );
  }

  if (passes.length === 0) {
    return (
      <section aria-label="ISS passes">
        {header}
        <StatusCard>
          <p className="text-base-content/70 text-sm">
            No passes above 10° elevation in the next 7 days.
          </p>
          <p className="text-base-content/60 text-xs">
            TLE {tleAge}. High-latitude locations see fewer passes.
          </p>
        </StatusCard>
      </section>
    );
  }

  const next = passes[0]!;

  return (
    <section aria-label="ISS passes" className="space-y-3">
      {header}

      {nextVisible && nextVisible.startMs !== next.startMs ? (
        <NextVisiblePassCard pass={nextVisible} timezone={timezone} />
      ) : null}

      <NextPassCard pass={next} tleAge={tleAge} timezone={timezone} />
      <PassWeekCard passes={passes} timezone={timezone} />
    </section>
  );
}
