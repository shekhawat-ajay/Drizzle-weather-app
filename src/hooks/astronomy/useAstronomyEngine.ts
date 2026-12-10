import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAllCelestialStatus, refreshLabels } from "@/utils/celestial";
import { computePositionsTier, computeStaticTier } from "@/utils/astronomyTiers";
import type { AstronomyPositions, AstronomyStatic } from "@/types/astronomy";
import type { CelestialStatus } from "@/types/celestial";
import type {
  AstronomyRequest,
  AstronomyRequestKind,
  AstronomyResponse,
} from "@/workers/astronomyProtocol";

const POSITION_REFRESH_MS = 5 * 60_000; // positions move visibly
const LABEL_REFRESH_MS = 60_000; // cheap label refresh, no library calls
const FULL_RECOMPUTE_MS = 30 * 60_000; // safety net

/**
 * One worker for the whole session. Spawning it and warming the engine's JIT costs
 * more than a compute, so leaving the page must not throw that away — the second
 * visit should not pay it again.
 */
const listeners = new Set<(response: AstronomyResponse) => void>();
let sharedWorker: Worker | null = null;

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;

  if (!sharedWorker) {
    // The URL must stay inline: it is how the bundler finds the worker entry.
    const worker = new Worker(
      new URL("../../workers/astronomy.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (event: MessageEvent<AstronomyResponse>) => {
      for (const listener of listeners) listener(event.data);
    };
    worker.onerror = (event) => {
      console.warn("Astronomy worker failed:", event.message);
    };
    sharedWorker = worker;
  }

  return sharedWorker;
}

/** Local midnight for the location, expressed as a UTC instant. */
function startOfDayIn(timezone: string): Date {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "01";
  const year = parseInt(get("year"), 10);
  const month = parseInt(get("month"), 10);
  const day = parseInt(get("day"), 10);

  const localMidnight = new Date(year, month - 1, day, 0, 0, 0, 0);
  const localMidnightInTargetTz = new Date(
    localMidnight.toLocaleString("en-US", { timeZone: timezone }),
  );
  const tzDiffMs = localMidnightInTargetTz.getTime() - localMidnight.getTime();

  return new Date(localMidnight.getTime() - tzDiffMs);
}

export interface AstronomyEngine {
  staticData: AstronomyStatic | null;
  positions: AstronomyPositions | null;
  celestial: CelestialStatus[] | null;
}

/**
 * Owns the astronomy compute: the shared worker, the refresh schedule, and the
 * plain data it returns. Nothing here blocks a paint — the engine's eclipse and
 * rise/set scanning runs off the main thread.
 */
export default function useAstronomyEngine(
  latitude: number,
  longitude: number,
  timezone: string | undefined,
  elevationM = 0,
): AstronomyEngine {
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const todayStartMs = useMemo(() => startOfDayIn(tz).getTime(), [tz]);

  const [staticData, setStaticData] = useState<AstronomyStatic | null>(null);
  const [positions, setPositions] = useState<AstronomyPositions | null>(null);
  const [celestial, setCelestial] = useState<CelestialStatus[] | null>(null);

  const nextIdRef = useRef(0);
  const generationRef = useRef(0);
  const locationKeyRef = useRef<string | null>(null);

  // Subscribe before anything is posted, so no reply can arrive unclaimed.
  useEffect(() => {
    const listener = (response: AstronomyResponse) => {
      if (response.generation !== generationRef.current) return; // stale location
      if (response.kind === "error") {
        console.warn("Astronomy worker failed:", response.message);
        return;
      }
      if (response.kind === "initial") {
        setStaticData(response.static);
        setPositions(response.positions);
      } else if (response.kind === "positions") {
        setPositions(response.positions);
      } else {
        setCelestial(response.celestial);
      }
    };

    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const send = useCallback(
    (kind: AstronomyRequestKind) => {
      const worker = getWorker();
      const request: AstronomyRequest = {
        id: (nextIdRef.current += 1),
        generation: generationRef.current,
        kind,
        latitude,
        longitude,
        elevationM,
        todayStartMs,
        nowMs: Date.now(),
      };

      if (worker) {
        worker.postMessage(request);
        return;
      }

      // No Worker in this environment: compute inline rather than render nothing.
      const generation = generationRef.current;
      const params = {
        latitude,
        longitude,
        elevationM,
        todayStart: new Date(todayStartMs),
        now: new Date(request.nowMs),
      };
      if (kind === "celestial") {
        setCelestial(getAllCelestialStatus(latitude, longitude, elevationM));
        return;
      }
      const staticTier = computeStaticTier(params);
      const positionTier = computePositionsTier(params);
      if (generation !== generationRef.current) return;
      if (kind === "initial") setStaticData(staticTier);
      setPositions(positionTier);
    },
    [latitude, longitude, elevationM, todayStartMs],
  );

  // Initial load and every location change start from nothing: the previous
  // location's sky must never be shown for the new one. Elevation arrives a moment
  // later and only refines the same sky, so it recomputes in place — the older
  // reply is still this location, and the worker answers in order.
  useEffect(() => {
    const locationKey = `${latitude}|${longitude}|${todayStartMs}`;
    if (locationKeyRef.current !== locationKey) {
      locationKeyRef.current = locationKey;
      generationRef.current += 1;
      setStaticData(null);
      setPositions(null);
      setCelestial(null);
    }

    send("initial");
    send("celestial");

    const positionTimer = setInterval(() => send("positions"), POSITION_REFRESH_MS);
    const recomputeTimer = setInterval(
      () => send("celestial"),
      FULL_RECOMPUTE_MS,
    );

    return () => {
      clearInterval(positionTimer);
      clearInterval(recomputeTimer);
    };
  }, [send, latitude, longitude, todayStartMs]);

  // Duration labels ("in 4 hr 20 m") tick every minute without recomputing.
  useEffect(() => {
    const timer = setInterval(() => {
      setCelestial((prev) => (prev ? refreshLabels(prev) : prev));
    }, LABEL_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  // Recompute a minute after the nearest rise/set so the state flips on time.
  useEffect(() => {
    if (!celestial) return;

    const now = Date.now();
    let nearest = Infinity;
    for (const status of celestial) {
      const at = status.futureEvent?.timestamp.getTime();
      if (at !== undefined && at > now && at < nearest) nearest = at;
    }
    if (nearest === Infinity) return;

    const timer = setTimeout(() => send("celestial"), nearest - now + 60_000);
    return () => clearTimeout(timer);
  }, [celestial, send]);

  return { staticData, positions, celestial };
}
