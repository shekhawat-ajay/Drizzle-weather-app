/**
 * Astronomy compute worker.
 *
 * The engine scans days of positions for eclipses and rise/set times — roughly
 * 200ms of work. Doing that on the main thread freezes scrolling and hover on the
 * page it was just opened from, so it runs here instead and returns plain data.
 */

import { computePositionsTier, computeStaticTier } from "@/utils/astronomyTiers";
import { getAllCelestialStatus } from "@/utils/celestial";
import type {
  AstronomyRequest,
  AstronomyResponse,
} from "@/workers/astronomyProtocol";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<AstronomyRequest>) => void) | null;
  postMessage: (message: AstronomyResponse) => void;
};

scope.onmessage = (event) => {
  const request = event.data;
  const { id, generation, latitude, longitude, elevationM } = request;

  try {
    const params = {
      latitude,
      longitude,
      elevationM,
      todayStart: new Date(request.todayStartMs),
      now: new Date(request.nowMs),
    };

    let response: AstronomyResponse;
    if (request.kind === "initial") {
      response = {
        id,
        generation,
        kind: "initial",
        static: computeStaticTier(params),
        positions: computePositionsTier(params),
      };
    } else if (request.kind === "positions") {
      response = {
        id,
        generation,
        kind: "positions",
        positions: computePositionsTier(params),
      };
    } else {
      response = {
        id,
        generation,
        kind: "celestial",
        celestial: getAllCelestialStatus(latitude, longitude, elevationM),
      };
    }

    scope.postMessage(response);
  } catch (error) {
    scope.postMessage({
      id,
      generation,
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
