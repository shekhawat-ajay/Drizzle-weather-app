import { useMemo } from "react";
import { getStargazingQuality } from "@/utils/astronomy";
import type {
  AstronomyData,
  AstronomyPositions,
  AstronomyStatic,
} from "@/types/astronomy";

/**
 * Merges the engine's two tiers and derives the stargazing verdict, which is
 * cheap and depends on cloud cover from the weather request as well.
 *
 * Returns null until the engine has both tiers, so callers never render a
 * half-built sky.
 */
export default function useAstronomy(
  staticData: AstronomyStatic | null,
  positions: AstronomyPositions | null,
  cloudCover?: number | null,
): AstronomyData | null {
  return useMemo(() => {
    if (!staticData || !positions) return null;

    const stargazing = getStargazingQuality(
      staticData.moon.illuminationFraction,
      staticData.sun.sunset,
      new Date(),
      cloudCover,
      positions.moonPosition.altitude,
      positions.sunPosition.altitude,
    );

    return {
      ...staticData,
      ...positions,
      stargazing,
    };
  }, [staticData, positions, cloudCover]);
}
