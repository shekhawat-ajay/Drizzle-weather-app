import { describe, expect, it } from "vitest";
import {
  azAltFromEnu,
  compassPoint,
  deviceDirection,
  enuFromAltAz,
  multiply4,
  perspectiveMatrix,
  projectPoint,
  viewMatrix,
  type Vec3,
} from "./geometry";

function applyMatrix(m: Float32Array, v: Vec3): Vec3 {
  const at = (index: number) => m[index] ?? 0;
  return [
    at(0) * v[0] + at(4) * v[1] + at(8) * v[2] + at(12),
    at(1) * v[0] + at(5) * v[1] + at(9) * v[2] + at(13),
    at(2) * v[0] + at(6) * v[1] + at(10) * v[2] + at(14),
  ];
}

describe("enuFromAltAz / azAltFromEnu", () => {
  it("maps the cardinal horizon points", () => {
    const north = enuFromAltAz(0, 0);
    expect(north[0]).toBeCloseTo(0, 6);
    expect(north[1]).toBeCloseTo(1, 6);
    expect(north[2]).toBeCloseTo(0, 6);

    const east = enuFromAltAz(0, 90);
    expect(east[0]).toBeCloseTo(1, 6);
    expect(east[1]).toBeCloseTo(0, 6);
  });

  it("maps the zenith and nadir", () => {
    const zenith = enuFromAltAz(90, 0);
    expect(zenith[2]).toBeCloseTo(1, 6);
    const nadir = enuFromAltAz(-90, 0);
    expect(nadir[2]).toBeCloseTo(-1, 6);
  });

  it("round-trips arbitrary positions", () => {
    for (const [alt, az] of [
      [12, 34],
      [-40, 210],
      [75, 359],
      [0, 180],
    ] as const) {
      const { alt: a, az: z } = azAltFromEnu(enuFromAltAz(alt, az));
      expect(a).toBeCloseTo(alt, 5);
      expect(z).toBeCloseTo(az, 5);
    }
  });
});

describe("deviceDirection", () => {
  it("points the rear camera at the nadir when the phone lies screen-up", () => {
    const { alt } = azAltFromEnu(deviceDirection(0, 0, 0));
    expect(alt).toBeCloseTo(-90, 4);
  });

  it("points at the zenith when the phone lies screen-down", () => {
    const { alt } = azAltFromEnu(deviceDirection(0, 180, 0));
    expect(alt).toBeCloseTo(90, 4);
  });

  it("looks north along the horizon when held upright with alpha 0", () => {
    const { alt, az } = azAltFromEnu(deviceDirection(0, 90, 0));
    expect(alt).toBeCloseTo(0, 4);
    expect(az).toBeCloseTo(0, 4);
  });

  it("turns toward the west as alpha increases", () => {
    const { az } = azAltFromEnu(deviceDirection(90, 90, 0));
    expect(az).toBeCloseTo(270, 4);
  });

  it("keeps the horizon level when the device rolls", () => {
    const level = azAltFromEnu(deviceDirection(0, 90, 0));
    const rolled = azAltFromEnu(deviceDirection(0, 90, 30));
    expect(rolled.alt).toBeCloseTo(level.alt, 4);
  });
});

describe("viewMatrix", () => {
  it("maps the forward direction to negative Z in view space", () => {
    const view = viewMatrix([0, 1, 0], [0, 0, 1]);
    const mapped = applyMatrix(view, [0, 1, 0]);
    expect(mapped[0]).toBeCloseTo(0, 5);
    expect(mapped[1]).toBeCloseTo(0, 5);
    expect(mapped[2]).toBeCloseTo(-1, 5);
  });

  it("stays finite when looking at the zenith", () => {
    const view = viewMatrix([0, 0, 1], [0, 0, 1]);
    for (const value of view) expect(Number.isFinite(value)).toBe(true);
  });
});

describe("perspectiveMatrix / projectPoint", () => {
  const width = 400;
  const height = 300;

  function makeMvp(dir: Vec3): Float32Array {
    const projection = perspectiveMatrix(60, width / height, 0.1, 10);
    const view = viewMatrix(dir, [0, 0, 1]);
    return multiply4(projection, view);
  }

  it("projects a point along the view direction to the screen centre", () => {
    const mvp = makeMvp([0, 1, 0]);
    const screen = projectPoint(mvp, [0, 1, 0], width, height);
    expect(screen.visible).toBe(true);
    expect(screen.x).toBeCloseTo(width / 2, 3);
    expect(screen.y).toBeCloseTo(height / 2, 3);
  });

  it("hides points behind the camera", () => {
    const mvp = makeMvp([0, 1, 0]);
    const screen = projectPoint(mvp, [0, -1, 0], width, height);
    expect(screen.visible).toBe(false);
  });

  it("keeps a point inside the field of view visible", () => {
    const mvp = makeMvp([0, 1, 0]);
    const offAxis = enuFromAltAz(0, 10);
    const screen = projectPoint(mvp, offAxis, width, height);
    expect(screen.visible).toBe(true);
    expect(screen.x).toBeGreaterThan(width / 2);
  });
});

describe("multiply4", () => {
  it("returns the other operand when multiplied by the identity", () => {
    const identity = new Float32Array([
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
    ]);
    const m = perspectiveMatrix(70, 1.5, 0.1, 100);
    const result = multiply4(identity, m);
    for (let i = 0; i < 16; i++) {
      expect(result[i] ?? 0).toBeCloseTo(m[i] ?? 0, 6);
    }
  });
});

describe("compassPoint", () => {
  it("rounds azimuths to the nearest of eight points", () => {
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(45)).toBe("NE");
    expect(compassPoint(90)).toBe("E");
    expect(compassPoint(359)).toBe("N");
    expect(compassPoint(-45)).toBe("NW");
  });
});
