import type { AstronomyPositions, AstronomyStatic } from "@/types/astronomy";
import type { CelestialStatus } from "@/types/celestial";

export type AstronomyRequestKind = "initial" | "positions" | "celestial";

export interface AstronomyRequest {
  id: number;
  /** Bumped on every location change, so replies for an old location are ignored. */
  generation: number;
  kind: AstronomyRequestKind;
  latitude: number;
  longitude: number;
  elevationM: number;
  todayStartMs: number;
  nowMs: number;
}

export type AstronomyResponse =
  | {
      id: number;
      generation: number;
      kind: "initial";
      static: AstronomyStatic;
      positions: AstronomyPositions;
    }
  | {
      id: number;
      generation: number;
      kind: "positions";
      positions: AstronomyPositions;
    }
  | {
      id: number;
      generation: number;
      kind: "celestial";
      celestial: CelestialStatus[];
    }
  | {
      id: number;
      generation: number;
      kind: "error";
      message: string;
    };
