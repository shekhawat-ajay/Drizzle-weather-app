import { Pause, Play, Moon, RotateCcw } from "lucide-react";
import type { SkyLayers } from "./types";
import {
  formatTimeOffset,
  TIME_RANGE_MINUTES,
  TIME_SLIDER_STEP_MINUTES,
} from "./timeTravel";

interface SkyControlsProps {
  layers: SkyLayers;
  onToggleLayer: (key: keyof SkyLayers) => void;
  offsetMinutes: number;
  onOffsetChange: (minutes: number) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  onResetTime: () => void;
  simulatedNow: Date;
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
];

export default function SkyControls({
  layers,
  onToggleLayer,
  offsetMinutes,
  onOffsetChange,
  playing,
  onPlayingChange,
  onResetTime,
  simulatedNow,
  nightMode,
  onNightModeChange,
  dim,
  onDimChange,
}: SkyControlsProps) {
  const dateText = simulatedNow.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  const timeText = simulatedNow.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <section
      aria-label="Sky display controls"
      className="border-base-content/10 bg-base-300/50 mb-3 rounded-xl border p-3"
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
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors active:scale-95 ${
                active
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-base-content/10 text-base-content/45 hover:text-base-content"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex shrink-0 items-baseline gap-2 sm:w-48">
          <span className="text-base-content/80 font-mono text-[11px]">
            {dateText} · {timeText}
          </span>
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] ${
              offsetMinutes === 0
                ? "bg-base-content/10 text-base-content/50"
                : "bg-primary/15 text-primary"
            }`}
          >
            {formatTimeOffset(offsetMinutes)}
          </span>
        </div>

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
          className="range range-xs range-primary min-w-0 flex-1"
        />

        <div className="flex shrink-0 items-center justify-center gap-1.5">
          <button
            type="button"
            aria-pressed={playing}
            onClick={() => onPlayingChange(!playing)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors active:scale-95 ${
              playing
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-base-content/10 text-base-content/60 hover:text-base-content"
            }`}
          >
            {playing ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={onResetTime}
            className="border-base-content/10 text-base-content/60 hover:text-base-content inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Now
          </button>
        </div>
      </div>

      <div className="border-base-content/10 mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t pt-2.5">
        <button
          type="button"
          aria-pressed={nightMode}
          onClick={() => onNightModeChange(!nightMode)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors active:scale-95 ${
            nightMode
              ? "border-red-400/40 bg-red-400/10 text-red-300"
              : "border-base-content/10 text-base-content/60 hover:text-base-content"
          }`}
        >
          <Moon className="h-3.5 w-3.5" />
          Night mode
        </button>

        <label className="text-base-content/50 flex items-center gap-2 text-[10px]">
          Dim
          <input
            type="range"
            min={35}
            max={100}
            step={5}
            value={Math.round(dim * 100)}
            onChange={(event) => onDimChange(Number(event.target.value) / 100)}
            aria-label="Sky brightness"
            className="range range-xs range-primary w-24"
          />
          <span className="text-base-content/70 w-7 font-mono text-[10px]">
            {Math.round(dim * 100)}%
          </span>
        </label>

        <span className="text-base-content/35 font-mono text-[9px]">
          ±7 days · 5 min steps · play = 15 min per tick
        </span>
      </div>
    </section>
  );
}
