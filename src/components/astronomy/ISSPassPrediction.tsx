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
    ? "Look up: dark sky, sunlit station — visible."
    : pass.issSunlit
      ? "Sunlit station, bright sky. Try a night pass below."
      : "Station in Earth's shadow; not visible.";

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
        SGP4 from public TLE · elevation ≥10° · visible = dark sky + sunlit
        station.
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
  const [retryKey, setRetryKey] = useState(0);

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
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Pass prediction is unavailable. Check your connection and retry.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, elevationM, retryKey]);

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
          <div role="alert" className="space-y-2">
            <p className="text-base-content/60 flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
              <Satellite size={14} aria-hidden="true" />
              Pass prediction unavailable
            </p>
            <p className="text-base-content/70 text-sm">{error}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="btn btn-sm"
            >
              Retry
            </button>
          </div>
        </StatusCard>
      </section>
    );
  }

  if (passes === null) {
    // The loaded state is a tall card stack (a pass summary plus a full week of
    // passes), so the loading shell mirrors that shape. Otherwise the section
    // grows by well over a viewport when the TLE lands and shoves the telemetry
    // cards below out from under the reader.
    return (
      <section aria-label="ISS passes" aria-busy="true">
        {header}
        <div className="space-y-3">
          {/* Mirrors the highlighted next-visible-pass card. */}
          <StatusCard gap="gap-2">
            <div
              className="flex min-h-[21px] flex-wrap items-center gap-2"
              aria-hidden="true"
            >
              <div className="skeleton size-3.5 shrink-0 rounded-full" />
              <div className="skeleton h-4 w-[119px] rounded" />
              <div className="skeleton h-[17.5px] w-[78px] rounded-full" />
              <div className="skeleton ml-auto h-[21px] w-[69px] rounded-full" />
            </div>
            <div aria-hidden="true">
              <span className="flex h-5 items-center">
                <span className="skeleton block h-4 w-full rounded" />
              </span>
              <span className="flex h-5 items-center sm:hidden">
                <span className="skeleton block h-4 w-2/3 rounded" />
              </span>
            </div>
          </StatusCard>

          {/* Mirrors the next-pass summary card. */}
          <StatusCard gap="gap-3">
            <div
              className="flex min-h-[21px] flex-wrap items-center gap-2"
              aria-hidden="true"
            >
              <div className="skeleton h-4 w-24 rounded" />
              <div className="skeleton h-[17.5px] w-24 rounded-full" />
              <div className="skeleton ml-auto h-5 w-20 rounded-full" />
            </div>
            <div
              className="grid min-h-[196px] grid-cols-2 gap-3 sm:min-h-[100px] sm:grid-cols-4"
              aria-hidden="true"
            >
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i}>
                  <div className="skeleton h-4 w-16 rounded" />
                  <div className="skeleton mt-1 h-4 w-12 rounded" />
                </div>
              ))}
            </div>
            <p className="text-base-content/60 flex items-center gap-1.5 text-xs leading-relaxed">
              <Clock size={12} aria-hidden="true" />
              Propagating orbit (SGP4)…
            </p>
          </StatusCard>

          {/* Mirrors the full-week pass list card. */}
          <StatusCard gap="gap-3">
            <div className="skeleton h-4 w-32 rounded" aria-hidden="true" />
            <div className="hidden md:block" aria-hidden="true">
              <div className="border-base-content/10 flex h-[32.5px] items-center gap-3 border-b">
                {Array.from({ length: 7 }, (_, i) => (
                  <div
                    key={i}
                    className={`skeleton h-3 rounded ${i === 0 ? "w-12" : "flex-1"}`}
                  />
                ))}
              </div>
              {Array.from({ length: 14 }, (_, i) => (
                <div
                  key={i}
                  className={`border-base-content/5 flex items-center gap-3 border-t ${
                    i === 13 ? "h-[34.5px]" : "h-[35px]"
                  }`}
                >
                  {Array.from({ length: 7 }, (_, j) => (
                    <div
                      key={j}
                      className={`skeleton h-3 rounded ${j === 0 ? "w-12" : "flex-1"}`}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="md:hidden" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <div
                  key={i}
                  className="border-base-content/10 min-h-[86px] border-t py-3 first:border-t-0 last:min-h-[85px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="skeleton h-4 w-36 rounded" />
                    <div className="skeleton h-5 w-16 rounded-full" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {Array.from({ length: 3 }, (_, j) => (
                      <div key={j}>
                        <div className="skeleton h-4 w-14 rounded" />
                        <div className="skeleton h-4 w-10 rounded" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p
              className="text-base-content/60 text-xs leading-relaxed"
              aria-hidden="true"
            >
              <span className="flex h-[19.5px] items-center">
                <span className="skeleton block h-4 w-full rounded" />
              </span>
              <span className="flex h-[19.5px] items-center sm:hidden">
                <span className="skeleton block h-4 w-full rounded" />
              </span>
            </p>
          </StatusCard>
        </div>
      </section>
    );
  }

  if (passes.length === 0) {
    return (
      <section aria-label="ISS passes">
        {header}
        <StatusCard>
          <p className="text-base-content/70 text-sm">
            No passes above 10° in the next 7 days.
          </p>
          <p className="text-base-content/60 text-xs">
            TLE {tleAge}. High latitudes see fewer passes.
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
