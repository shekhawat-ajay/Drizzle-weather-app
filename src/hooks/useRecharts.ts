import { useEffect, useState } from "react";

type RechartsModule = typeof import("recharts");

let rechartsPromise: Promise<RechartsModule> | null = null;

function loadRecharts(): Promise<RechartsModule> {
  rechartsPromise ??= import("recharts");
  return rechartsPromise;
}

/**
 * Loads recharts on demand instead of in the initial page chunk.
 *
 * Recharts is a large charting library, so keeping it out of the first bundle
 * lets the rest of the page render sooner. Components should show a
 * same-sized placeholder while this returns `null`.
 */
export default function useRecharts(): RechartsModule | null {
  const [recharts, setRecharts] = useState<RechartsModule | null>(null);

  useEffect(() => {
    let active = true;
    void loadRecharts().then((module) => {
      if (active) setRecharts(module);
    });
    return () => {
      active = false;
    };
  }, []);

  return recharts;
}
