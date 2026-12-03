import { useCallback, useEffect, useState, type RefObject } from "react";

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

type FullscreenTarget = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

/**
 * Fullscreen toggle for a sky view. Uses the native Fullscreen API where it
 * exists and falls back to a fixed, viewport-filling layer on browsers that
 * do not support element fullscreen (notably iOS Safari).
 */
export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const sync = () => {
      const doc = document as FullscreenDocument;
      const element = target.current;
      const current =
        doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      setNative(Boolean(element) && element === current);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    sync();
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, [target]);

  // The fallback layer covers the page, so lock scrolling and let Escape close.
  useEffect(() => {
    if (!fallback) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("sky-fullscreen-fallback");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFallback(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove("sky-fullscreen-fallback");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fallback]);

  const toggle = useCallback(async () => {
    if (fallback) {
      setFallback(false);
      return;
    }

    const doc = document as FullscreenDocument;
    if (native) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch {
        // The element may already have left fullscreen.
      }
      return;
    }

    const element = target.current;
    if (!element) return;
    const candidate = element as FullscreenTarget;
    const request =
      candidate.requestFullscreen ?? candidate.webkitRequestFullscreen;
    if (request) {
      try {
        await request.call(candidate);
        return;
      } catch {
        // Fall through to the CSS layer when the browser refuses.
      }
    }
    setFallback(true);
  }, [fallback, native, target]);

  return { active: native || fallback, native, fallback, toggle };
}
