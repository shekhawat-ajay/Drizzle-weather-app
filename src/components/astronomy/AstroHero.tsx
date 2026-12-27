import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Minus, Sparkles, Sun, Telescope } from "lucide-react";
import type { AstronomyData } from "@/types/astronomy";
import type { ResultType } from "@/schema/location";

const stars = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  top: `${Math.random() * 100}%`,
  left: `${Math.random() * 100}%`,
  size: Math.random() * 1.6 + 1,
  delay: `${Math.random() * 4}s`,
  duration: `${2 + Math.random() * 3}s`,
}));

const IMPACT_META = {
  positive: { Icon: ArrowUp, label: "Positive impact" },
  negative: { Icon: ArrowDown, label: "Negative impact" },
  neutral: { Icon: Minus, label: "Neutral impact" },
} as const;

export function StarField() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-60"
    >
      {stars.map((s) => (
        <span
          key={s.id}
          className="animate-twinkle absolute rounded-full bg-base-content"
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            animationDelay: s.delay,
            animationDuration: s.duration,
          }}
        />
      ))}
    </div>
  );
}

function formatLocal(timezone: string) {
  const now = new Date();
  return {
    time: new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: timezone,
      timeZoneName: "short",
    }).format(now),
    date: new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: timezone,
    }).format(now),
  };
}

interface AstroHeroProps {
  location: ResultType;
  timezone: string;
  stargazing: AstronomyData["stargazing"];
  isDaytime: boolean;
}

export default function AstroHero({
  location,
  timezone,
  stargazing,
  isDaytime,
}: AstroHeroProps) {
  const [local, setLocal] = useState(() => formatLocal(timezone));

  useEffect(() => {
    setLocal(formatLocal(timezone));
    const id = setInterval(() => setLocal(formatLocal(timezone)), 30_000);
    return () => clearInterval(id);
  }, [timezone]);

  const good = stargazing.score >= 60;
  const fair = stargazing.score >= 40;

  const verdictTone = isDaytime
    ? "text-accent"
    : good
      ? "text-primary"
      : fair
        ? "text-accent"
        : "text-base-content/70";

  return (
    <header className="card relative overflow-hidden border border-base-content/10 bg-base-200">
      <StarField />

      <div className="card-body relative z-10 gap-6 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Telescope
              className="h-6 w-6 shrink-0 text-primary"
              aria-hidden="true"
            />
            <h2
              id="astronomy-heading"
              tabIndex={-1}
              className="text-2xl font-bold tracking-tight text-primary"
            >
              Astronomy
            </h2>
          </div>
          <p className="mt-2 text-sm font-medium text-base-content">
            {location.name}, {location.country}
          </p>
          <p className="text-base-content/60 mt-0.5 font-mono text-xs">
            {local.date} · {local.time}
          </p>
        </div>

        <div className="mt-1 w-full border-t border-base-content/10 pt-5 md:mt-0 md:w-64 md:shrink-0 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          <div className="flex items-center gap-2">
            {isDaytime ? (
              <Sun size={15} className="text-accent" aria-hidden="true" />
            ) : (
              <Sparkles
                size={15}
                className={verdictTone}
                aria-hidden="true"
              />
            )}
            <span className="text-base-content/60 text-xs font-medium">
              {isDaytime ? "Sun is up" : "Tonight"}
            </span>
            {!isDaytime ? (
              <span
                className={`ml-auto inline-block w-14 shrink-0 text-right font-mono text-lg font-bold tabular-nums ${verdictTone}`}
              >
                <span className="sr-only">Stargazing score </span>
                {stargazing.score}
                <span className="text-base-content/60 text-xs font-medium">
                  /100
                </span>
              </span>
            ) : null}
          </div>

          <p className={`mt-1 text-3xl font-bold ${verdictTone}`}>
            {isDaytime ? "Daytime" : stargazing.label}
          </p>
          <p className="text-base-content/70 mt-1 text-sm leading-relaxed">
            {stargazing.description}
          </p>

          {!isDaytime && stargazing.factors.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {stargazing.factors.slice(0, 3).map((factor) => {
                const { Icon, label } = IMPACT_META[factor.impact];
                return (
                  <span
                    key={factor.param}
                    title={factor.detail}
                    className={`badge badge-sm gap-1 ${
                      factor.impact === "positive"
                        ? "badge-primary"
                        : factor.impact === "negative"
                          ? "badge-accent"
                          : "badge-ghost"
                    }`}
                  >
                    <Icon size={10} aria-hidden="true" />
                    <span className="sr-only">{label}: </span>
                    {factor.param}
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
