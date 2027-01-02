import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  LocateFixed,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import type { SkyObjectDetails } from "./objectDetails";
import { formatEventTime } from "./skyTime";

interface SkyShareContext {
  locationName?: string;
  latitude: number;
  longitude: number;
  time: Date;
  timeZone?: string | undefined;
}

interface SkyObjectCardProps {
  details: SkyObjectDetails;
  onClose: () => void;
  onFindInSky?: () => void;
  onSeeAlso?: (id: string) => void;
  shareContext?: SkyShareContext;
}

type ShareState = "idle" | "copied" | "shared" | "error";

export default function SkyObjectCard({
  details,
  onClose,
  onFindInSky,
  onSeeAlso,
  shareContext,
}: SkyObjectCardProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [shareState, setShareState] = useState<ShareState>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPhotoFailed(false);
    setShareState("idle");
  }, [details.id]);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const share = async () => {
    const url = window.location.href;
    const when = shareContext
      ? formatEventTime(
          shareContext.time,
          shareContext.time,
          shareContext.timeZone,
        )
      : "";
    const location = shareContext?.locationName
      ? ` from ${shareContext.locationName}`
      : "";
    const whenText = when ? ` at ${when}` : "";
    const text = `${details.name} (${details.subtitle})${location}${whenText} — ${details.description}`;
    const data = { title: `Drizzle · ${details.name}`, text, url };
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share(data);
        setShareState("shared");
      } else if (
        typeof navigator !== "undefined" &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareState("copied");
      } else {
        setShareState("error");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareState("copied");
      } catch {
        setShareState("error");
      }
    }
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setShareState("idle"), 2200);
  };

  const shareLabel =
    shareState === "copied"
      ? "Link copied"
      : shareState === "shared"
        ? "Shared"
        : shareState === "error"
          ? "Share unavailable"
          : "Share";
  const photo = photoFailed ? null : details.photo;

  return (
    <section
      aria-label={`Details for ${details.name}`}
      className="card pointer-events-auto max-h-[68vh] overflow-y-auto border border-base-content/10 bg-base-200 text-base-content shadow-2xl"
    >
      <div className="card-body gap-0 p-0">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-base-content/10 bg-base-200/95 px-3 py-2.5 backdrop-blur">
          <div className="min-w-0">
            <p className="text-accent font-mono text-xs uppercase tracking-wider">
              {details.subtitle}
            </p>
            <h3 className="truncate text-sm font-semibold">{details.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close object details"
            className="text-base-content/60 hover:bg-base-content/10 hover:text-base-content -mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors sm:h-7 sm:w-7"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {photo && (
          <figure className="border-base-content/10 flex w-full flex-col border-b">
            <div className="bg-base-300 relative aspect-[16/9] w-full shrink-0 overflow-hidden">
              <img
                src={photo.src}
                srcSet={photo.srcSet}
                sizes="(min-width: 640px) 320px, 92vw"
                alt={photo.alt}
                loading="lazy"
                decoding="async"
                onError={() => setPhotoFailed(true)}
                className="h-full w-full object-cover"
              />
            </div>
            <figcaption className="text-base-content/60 flex min-h-11 w-full min-w-0 items-center justify-between gap-2 px-3 py-1.5 text-xs sm:min-h-0">
              <span className="min-w-0 truncate">{photo.alt}</span>
              {photo.href ? (
                <a
                  href={photo.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="hover:text-base-content inline-flex min-h-11 shrink-0 items-center gap-1 underline underline-offset-2 sm:min-h-0"
                >
                  {photo.credit}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : (
                <span className="shrink-0">{photo.credit}</span>
              )}
            </figcaption>
          </figure>
        )}

        <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
          <span
            className={`badge badge-sm ${
              details.aboveHorizon
                ? "badge-success badge-outline"
                : "badge-ghost"
            }`}
          >
            {details.aboveHorizon ? "Above horizon" : "Below horizon"}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            {onFindInSky && (
              <button
                type="button"
                onClick={onFindInSky}
                className="btn btn-primary btn-sm h-11 sm:h-8"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Find in sky
              </button>
            )}
            <button
              type="button"
              onClick={() => void share()}
              className="btn btn-ghost btn-sm h-11 sm:h-8"
            >
              {shareState === "copied" || shareState === "shared" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              {shareLabel}
            </button>
          </div>
        </div>

        <p className="text-base-content/70 px-3 pt-2 text-xs leading-relaxed">
          {details.description}
        </p>

        {details.rows.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3 pt-2.5 text-xs">
            {details.rows.map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-baseline justify-between gap-2"
              >
                <dt className="text-base-content/60 shrink-0">{row.label}</dt>
                <dd className="text-base-content truncate text-right font-mono text-xs">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="border-base-content/10 mt-2.5 border-t px-3 py-2.5">
          <div className="bg-base-300/60 flex gap-2 rounded-lg p-2">
            <Sparkles
              className="text-accent mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <p className="text-base-content/80 text-xs leading-relaxed">
              <span className="text-base-content block text-xs font-medium">
                Did you know?
              </span>
              {details.funFact}
            </p>
          </div>
        </div>

        {details.seeAlso.length > 0 && (
          <div className="border-base-content/10 border-t px-3 py-2.5">
            <p className="text-base-content/60 mb-1.5 text-xs uppercase tracking-wider">
              See also
            </p>
            <div className="flex flex-wrap gap-1.5">
              {details.seeAlso.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSeeAlso?.(item.id)}
                  className="btn btn-outline btn-sm h-11 sm:h-8"
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-base-content/10 grid grid-cols-2 gap-2 border-t px-3 py-2.5 text-xs">
          <div>
            <p className="text-base-content/60 text-xs uppercase tracking-wider">
              Next rise
            </p>
            <p className="text-accent font-mono">{details.riseLabel}</p>
          </div>
          <div>
            <p className="text-base-content/60 text-xs uppercase tracking-wider">
              Next set
            </p>
            <p className="text-base-content font-mono">{details.setLabel}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
