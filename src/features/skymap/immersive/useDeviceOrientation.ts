import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";

export interface DevicePose {
  /** W3C alpha in degrees (counter-clockwise from north). */
  alpha: number;
  /** Front-to-back tilt in degrees. */
  beta: number;
  /** Left-to-right tilt in degrees. */
  gamma: number;
  /** True when alpha is referenced to true north. */
  absolute: boolean;
  /** Current screen rotation (0, 90, 180, 270). */
  screenAngle: number;
  timestamp: number;
}

export type DeviceOrientationStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "unsupported"
  | "insecure"
  | "error";

export interface DeviceOrientationResult {
  /** Latest pose, updated without triggering React renders. */
  poseRef: MutableRefObject<DevicePose | null>;
  status: DeviceOrientationStatus;
  active: boolean;
  /** True once the sensor has produced a usable pose. */
  hasData: boolean;
  /** True when the pose is referenced to true north. */
  absolute: boolean;
  start: () => Promise<void>;
  stop: () => void;
}

interface PermissionCapableConstructor {
  requestPermission?: (
    absolute?: boolean,
  ) => Promise<"granted" | "denied">;
}

interface WebkitOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

function orientationSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.DeviceOrientationEvent !== "undefined"
  );
}

function orientationSecure(): boolean {
  return typeof window !== "undefined" && window.isSecureContext;
}

function readScreenAngle(): number {
  if (typeof window === "undefined") return 0;
  const orientation = window.screen?.orientation;
  if (orientation && typeof orientation.angle === "number") {
    return orientation.angle;
  }
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === "number" ? legacy : 0;
}

/**
 * Subscribe to the device orientation sensor for the immersive sky view.
 *
 * Prefers `deviceorientationabsolute` (alpha referenced to north), falls back
 * to `deviceorientation`, and uses iOS `webkitCompassHeading` when present.
 * Poses are written to a ref so a 60 Hz sensor stream never re-renders React.
 * iOS requires `start()` to be called from a user gesture so it can request
 * motion permission.
 */
export function useDeviceOrientation(): DeviceOrientationResult {
  const poseRef = useRef<DevicePose | null>(null);
  const lastAbsoluteRef = useRef(0);
  const hasDataRef = useRef(false);
  const absoluteRef = useRef(false);

  const [status, setStatus] = useState<DeviceOrientationStatus>(() => {
    if (!orientationSecure()) return "insecure";
    return orientationSupported() ? "idle" : "unsupported";
  });
  const [active, setActive] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [absolute, setAbsolute] = useState(false);

  const stop = useCallback(() => {
    setActive(false);
    setStatus((prev) =>
      prev === "unsupported" || prev === "insecure" ? prev : "idle",
    );
    poseRef.current = null;
    hasDataRef.current = false;
    absoluteRef.current = false;
    setHasData(false);
    setAbsolute(false);
  }, []);

  const start = useCallback(async () => {
    if (!orientationSecure()) {
      setStatus("insecure");
      return;
    }
    if (!orientationSupported()) {
      setStatus("unsupported");
      return;
    }

    setStatus("requesting");
    const constructor = window.DeviceOrientationEvent as unknown as
      | PermissionCapableConstructor
      | undefined;

    if (constructor && typeof constructor.requestPermission === "function") {
      try {
        // `true` also requests magnetometer access so the heading can be
        // referenced to true north instead of an arbitrary start angle.
        const permission = await constructor.requestPermission(true);
        if (permission !== "granted") {
          setStatus("denied");
          return;
        }
      } catch {
        setStatus("denied");
        return;
      }
    }

    setActive(true);
    setStatus("active");
  }, []);

  useEffect(() => {
    if (!active) return;

    let disposed = false;

    const update = (
      event: DeviceOrientationEvent,
      forcedAbsolute: boolean,
    ) => {
      if (
        event.alpha == null ||
        event.beta == null ||
        event.gamma == null ||
        disposed
      ) {
        return;
      }

      const webkitHeading = (event as WebkitOrientationEvent)
        .webkitCompassHeading;
      const hasCompassHeading =
        typeof webkitHeading === "number" && Number.isFinite(webkitHeading);
      const isAbsolute =
        forcedAbsolute || event.absolute === true || hasCompassHeading;

      if (!isAbsolute) {
        // Ignore relative events while a fresh absolute stream is available.
        if (performance.now() - lastAbsoluteRef.current < 1500) return;
      } else {
        lastAbsoluteRef.current = performance.now();
      }

      const alpha = hasCompassHeading
        ? (360 - (webkitHeading as number)) % 360
        : event.alpha;

      poseRef.current = {
        alpha,
        beta: event.beta,
        gamma: event.gamma,
        absolute: isAbsolute,
        screenAngle: readScreenAngle(),
        timestamp: event.timeStamp,
      };

      if (!hasDataRef.current) {
        hasDataRef.current = true;
        setHasData(true);
      }
      if (isAbsolute !== absoluteRef.current) {
        absoluteRef.current = isAbsolute;
        setAbsolute(isAbsolute);
      }
    };

    const onAbsolute = (event: Event) =>
      update(event as DeviceOrientationEvent, true);
    const onRelative = (event: Event) =>
      update(event as DeviceOrientationEvent, false);

    window.addEventListener("deviceorientationabsolute", onAbsolute);
    window.addEventListener("deviceorientation", onRelative);

    return () => {
      disposed = true;
      window.removeEventListener("deviceorientationabsolute", onAbsolute);
      window.removeEventListener("deviceorientation", onRelative);
      poseRef.current = null;
    };
  }, [active]);

  return { poseRef, status, active, hasData, absolute, start, stop };
}
