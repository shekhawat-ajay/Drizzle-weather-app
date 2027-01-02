import { Pause, Play, Moon, CalendarClock } from "lucide-react";
import type { SkyLayers } from "./types";
import {
  formatTimeOffset,
  offsetMinutesBetween,
  PLAY_SPEEDS,
  TIME_ANCHORS,
  TIME_PRESETS,
  TIME_RANGE_MINUTES,
  TIME_SLIDER_STEP_MINUTES,
  clampTimeOffset,
} from "./timeTravel";
import {
  formatClockTime,
  formatDateTimeInput,
  formatDayMonth,
  parseDateTimeInput,
} from "./skyTime";

interface SkyControlsProps {
  layers: SkyLayers;
  onToggleLayer: (key: keyof SkyLayers) => void;
  offsetMinutes: number;
  onOffsetChange: (minutes: number) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  speedId: string;
  onSpeedChange: (id: string) => void;
  onResetTime: () => void;
  simulatedNow: Date;
  /** Real "now" used to convert the date/time picker into an offset. */
  realNow: Date;
  /** IANA time zone of the selected location. */
  timeZone?: string | undefined;
  nightMode: boolean;
  onNightModeChange: (enabled: boolean) => void;
  dim: number;
  onDimChange: (dim: number) => void;
}

const LAYER_TOGGLES: Array<{ key: keyof SkyLayers; label: string }> = [
  { key: "stars", label: "Stars" },
  { key: "constellations", label: "Constellations" },
  { key: "dso", label: "Deep sky" },
  { key: "solarSystem", label: "Solar system" },
  { key: "grid", label: "Grid" },
  { key: "horizon", label: "Horizon" },
  { key: "ecliptic", label: "Ecliptic" },
  { key: "meteors", label: "Meteors" },
  { key: "gradient", label: "Gradient" },
  { key: "milkyWay", label: "Milky Way" },
];

const DIM_LEVELS: Array<{ id: string; label: string; value: number }> = [
  { id: "high", label: "High", value: 1 },
  { id: "medium", label: "Med", value: 0.65 },
  { id: "low", label: "Low", value: 0.4 },
];

function nearestDimId(dim: number): string {
  let best = DIM_LEVELS[0]!;
  let bestDistance = Infinity;
  for (const level of DIM_LEVELS) {
    const distance = Math.abs(level.value - dim);
    if (distance < bestDistance) {
      best = level;
      bestDistance = distance;
    }
  }
  return best.id;
}

function anchorPosition(minutes: number): string {
  return `${((minutes + TIME_RANGE_MINUTES) / (2 * TIME_RANGE_MINUTES)) * 100}%`;
}

export default function SkyControls({
  layers,
  onToggleLayer,
  offsetMinutes,
  onOffsetChange,
  playing,
  onPlayingChange,
  speedId,
  onSpeedChange,
  onResetTime,
  simulatedNow,
  realNow,
  timeZone,
  nightMode,
  onNightModeChange,
  dim,
  onDimChange,
}: SkyControlsProps) {
  const dateText = formatDayMonth(simulatedNow, timeZone);
  const timeText = formatClockTime(simulatedNow, timeZone);
  const dateTimeValue = formatDateTimeInput(simulatedNow, timeZone);
  const activeDimId = nearestDimId(dim);
  const activeSpeed = PLAY_SPEEDS.find((item) => item.id === speedId);

  return (
    <section
      aria-label="Sky display controls"
      className="border-base-content/10 mb-3 border-b pb-3"
    >
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {LAYER_TOGGLES.map(({ key, label }) => {
          const active = layers[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onToggleLayer(key)}
              className={`btn btn-sm h-11 px-3 sm:h-8 sm:px-2 ${
                active
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "btn-ghost"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label className="input flex h-12 items-center gap-1.5 font-mono text-xs sm:h-9">
              <CalendarClock className="text-base-content/60 h-3.5 w-3.5 shrink-0" />
              <span className="sr-only">Date and time at the location</span>
              <input
                type="datetime-local"
                value={dateTimeValue}
                onChange={(event) => {
                  const parsed = parseDateTimeInput(event.target.value, timeZone);
                  if (!parsed) return;
                  onPlayingChange(false);
                  onOffsetChange(offsetMinutesBetween(realNow, parsed));
                }}
                aria-label="Jump to date and time"
                className="h-11 min-w-0 bg-transparent text-base outline-none sm:h-8 sm:text-xs"
              />
            </label>
            <span className="text-base-content/80 font-mono text-xs whitespace-nowrap tabular-nums">
              {dateText} · {timeText}
            </span>
            <span
              key={offsetMinutes}
              className={`inline-block w-[4.5rem] shrink-0 rounded-full px-1.5 py-0.5 text-center font-mono text-xs whitespace-nowrap tabular-nums ${
                offsetMinutes === 0
                  ? "bg-base-content/10 text-base-content/60"
                  : "bg-primary/15 text-primary"
              }`}
            >
              {formatTimeOffset(offsetMinutes)}
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              aria-pressed={playing}
              onClick={() => onPlayingChange(!playing)}
              className={`btn btn-sm h-11 w-24 justify-center whitespace-nowrap sm:h-8 ${
                playing ? "btn-primary" : "btn-ghost"
              }`}
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {playing ? "Pause" : "Play"}
            </button>
            <div
              className="join"
              role="group"
              aria-label="Playback speed"
              title={activeSpeed ? `${activeSpeed.label} speed` : undefined}
            >
              {PLAY_SPEEDS.map((speed) => (
                <button
                  key={speed.id}
                  type="button"
                  aria-pressed={speed.id === speedId}
                  aria-label={`${speed.label} speed`}
                  onClick={() => onSpeedChange(speed.id)}
                  className={`btn join-item btn-sm h-11 min-w-11 px-3 sm:h-8 sm:min-w-8 sm:px-2 ${
                    speed.id === speedId ? "btn-primary" : "btn-ghost"
                  }`}
                >
                  {speed.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={offsetMinutes === preset.minutes}
              onClick={() => {
                onPlayingChange(false);
                if (preset.minutes === 0) onResetTime();
                else onOffsetChange(clampTimeOffset(preset.minutes));
              }}
              className={`btn btn-sm h-11 px-3 sm:h-8 sm:px-2 ${
                offsetMinutes === preset.minutes
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "btn-ghost"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div>
          <input
            type="range"
            min={-TIME_RANGE_MINUTES}
            max={TIME_RANGE_MINUTES}
            step={TIME_SLIDER_STEP_MINUTES}
            value={offsetMinutes}
            onChange={(event) => {
              onPlayingChange(false);
              onOffsetChange(Number(event.target.value));
            }}
            aria-label="Time travel"
            aria-valuetext={`${formatTimeOffset(offsetMinutes)}, ${dateText} ${timeText}`}
            className="range range-xs range-primary w-full"
          />
          <div className="text-base-content/60 relative mt-0.5 flex h-11 items-center justify-between text-xs sm:block sm:h-6">
            {TIME_ANCHORS.map((anchor) => (
              <button
                key={anchor.label}
                type="button"
                onClick={() => {
                  onPlayingChange(false);
                  if (anchor.minutes === 0) onResetTime();
                  else onOffsetChange(anchor.minutes);
                }}
                aria-label={`Jump to ${anchor.label}`}
                style={{
                  left:
                    anchor.minutes <= -TIME_RANGE_MINUTES
                      ? "0%"
                      : anchor.minutes >= TIME_RANGE_MINUTES
                        ? "100%"
                        : anchorPosition(anchor.minutes),
                }}
                className={`inline-flex h-11 min-w-11 items-center justify-center rounded px-1 font-mono text-xs transition-colors hover:text-base-content sm:absolute sm:top-0 sm:h-6 sm:min-w-0 sm:justify-start ${
                  anchor.minutes <= -TIME_RANGE_MINUTES
                    ? ""
                    : anchor.minutes >= TIME_RANGE_MINUTES
                      ? "sm:-translate-x-full"
                      : "sm:-translate-x-1/2"
                } ${anchor.minutes === 0 ? "text-primary" : ""}`}
              >
                {anchor.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="border-base-content/10 mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t pt-2.5">
        <button
          type="button"
          aria-pressed={nightMode}
          onClick={() => onNightModeChange(!nightMode)}
          className={`btn btn-sm h-11 sm:h-8 ${nightMode ? "btn-accent" : "btn-ghost"}`}
        >
          <Moon className="h-3.5 w-3.5" />
          Red night mode
        </button>

        <div className="flex items-center gap-1.5">
          <span className="text-base-content/60 text-xs">Dim</span>
          <div
            className="join"
            role="group"
            aria-label="Night mode dim level"
          >
            {DIM_LEVELS.map((level) => (
              <button
                key={level.id}
                type="button"
                aria-pressed={activeDimId === level.id}
                aria-label={`${level.label} night brightness`}
                onClick={() => onDimChange(level.value)}
                disabled={!nightMode}
                className={`btn join-item btn-sm h-11 min-w-11 px-3 sm:h-8 sm:min-w-8 sm:px-2 ${
                  activeDimId === level.id ? "btn-accent" : "btn-ghost"
                }`}
              >
                {level.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-base-content/60 font-mono text-xs">
          ±7 days · 5 min steps · play {activeSpeed?.label ?? "1×"}
        </span>
      </div>
    </section>
  );
}
