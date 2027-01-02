import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { coordinatesFromId } from "./search";
import { createHorizonFrame, formatDec, formatRa } from "./skyMath";
import {
  constellationName,
  dsoTypeLabel,
  showerSummary,
  starLabel,
  titleCase,
} from "./display";
import { drawPhaseDisc } from "./phase";
import { apparentRadiusPx, horizonDim } from "./horizon";
import {
  renderAlpha,
  skyRenderPalette,
  type SkyPalette,
} from "./skyPalette";
import SkyFullscreenButton from "./SkyFullscreenButton";
import type { SkyMoonPosition } from "./skyBodies";
import { MILKY_WAY_RINGS } from "./skyFeatures";
import type {
  SkyConstellation,
  SkyDso,
  SkyLayers,
  SkyShower,
  SkyStar,
} from "./types";

export interface SkyPlanet {
  name: string;
  alt: number;
  az: number;
  angularDiameterDeg?: number;
  phaseFraction: number;
  phaseAngle: number;
}

export interface SkyMoon {
  alt: number;
  az: number;
  angularDiameterDeg?: number;
  phaseFraction: number;
  phaseAngle: number;
}

interface SkySun {
  alt: number;
  az: number;
  angularDiameterDeg?: number;
}

interface SkyMapViewProps {
  stars: SkyStar[];
  constellations: SkyConstellation[];
  dso: SkyDso[];
  showers: SkyShower[];
  planets: SkyPlanet[];
  sun: SkySun | null;
  moon: SkyMoon | null;
  moons?: SkyMoonPosition[];
  latitude: number;
  longitude: number;
  elevationM?: number;
  now: Date;
  layers: SkyLayers;
  selectedId: string | null;
  focus?: { id: string; nonce: number } | null;
  nightMode?: boolean;
  dim?: number;
  onSelect: (id: string | null) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

type HitKind =
  | "star"
  | "dso"
  | "planet"
  | "sun"
  | "moon"
  | "satellite"
  | "shower"
  | "coordinate";

interface HitTarget {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: HitKind;
  alt: number;
  az: number;
}

interface HitDescription {
  name: string;
  detail: string;
}

interface LabelCandidate {
  text: string;
  x: number;
  y: number;
  font: string;
  color: string;
  priority: number;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
}

interface AltAzPoint {
  alt: number;
  az: number;
}

interface StarPoint {
  s: SkyStar;
  alt: number;
  az: number;
}

interface DsoPoint {
  d: SkyDso;
  alt: number;
  az: number;
}

interface ShowerPoint {
  s: SkyShower;
  alt: number;
  az: number;
}

interface Figure {
  c: SkyConstellation;
  label: AltAzPoint;
  strokes: AltAzPoint[][];
}

interface CoordinateTarget {
  id: string;
  alt: number;
  az: number;
  ra: number;
  dec: number;
}

interface DrawScene {
  planets: SkyPlanet[];
  sun: SkySun | null;
  moon: SkyMoon | null;
  moons: SkyMoonPosition[];
  coords: CoordinateTarget[];
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const STAR_TIERS = [
  { maxMag: 1, size: 2.4, alpha: 0.95 },
  { maxMag: 2, size: 1.9, alpha: 0.95 },
  { maxMag: 3, size: 1.4, alpha: 0.8 },
  { maxMag: Infinity, size: 1.0, alpha: 0.6 },
] as const;

function normalizeAz(value: number): number {
  return ((value % 360) + 360) % 360;
}

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function prepareCanvas(
  canvas: HTMLCanvasElement,
  size: number,
): CanvasRenderingContext2D | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const backing = Math.round(size * dpr);
  if (canvas.width !== backing) canvas.width = backing;
  if (canvas.height !== backing) canvas.height = backing;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  return ctx;
}

/** Small "radiating" marker for a meteor-shower radiant. */
function drawRadiant(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pal: SkyPalette,
) {
  ctx.strokeStyle = renderAlpha(pal, pal.radiant, 90);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(x + cos * 5, y + sin * 5);
    ctx.lineTo(x + cos * 9, y + sin * 9);
    ctx.stroke();
  }
}

function isDwarfPlanet(name: string): boolean {
  return name.toLowerCase() === "pluto";
}

function drawBaseLayer(
  ctx: CanvasRenderingContext2D,
  {
    size,
    azOffset,
    zoom,
    layers,
    pal,
    points,
    figures,
    dsoPoints,
    showerPoints,
    eclipticPoints,
    milkyWay,
    scene,
    horizonAltDeg,
  }: {
    size: number;
    azOffset: number;
    zoom: number;
    layers: SkyLayers;
    pal: SkyPalette;
    points: StarPoint[];
    figures: Figure[];
    dsoPoints: DsoPoint[];
    showerPoints: ShowerPoint[];
    eclipticPoints: AltAzPoint[];
    milkyWay: AltAzPoint[][];
    scene: DrawScene;
    horizonAltDeg: number;
  },
): HitTarget[] {
  const cx = size / 2;
  const cy = size / 2;
  // The chart keeps a band outside the horizon for dimmed, below-horizon
  // objects. Below-horizon radius grows with the square root of depth so
  // the crowded region near the horizon gets more room than the nadir.
  const OUTER = size / 2 - 14;
  const UNDER = OUTER * 0.16;
  const R = OUTER - UNDER;

  // Zenith-centred view: centre = straight up, edge = visible horizon.
  // East is on the left, as on a standard "looking up" star chart.
  const aboveSpan = Math.max(1, 90 - horizonAltDeg);
  const radiusForAltitude = (alt: number): number => {
    const base =
      alt >= horizonAltDeg
        ? ((90 - alt) / aboveSpan) * R
        : R +
          Math.sqrt(Math.max(0, Math.min(90, horizonAltDeg - alt)) / 90) *
            UNDER;
    return base * zoom;
  };
  const project = (alt: number, az: number): [number, number] => {
    const r = radiusForAltitude(alt);
    const a = ((az + azOffset - 90) * Math.PI) / 180;
    return [cx - Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const pxPerDeg = (R * zoom) / aboveSpan;
  const isAbove = (alt: number): boolean => alt > horizonAltDeg;
  const labelScale = Math.min(1.8, Math.max(1, Math.sqrt(zoom)));

  // Opaque sky canvas background so the renderer, not CSS, owns the surface
  // colour (including night-red).
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, size, size);

  if (layers.gradient) {
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * zoom);
    gradient.addColorStop(0, pal.base);
    gradient.addColorStop(0.55, pal.base);
    gradient.addColorStop(1, pal.base300);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  // Soft centre glow so the eye reads the zenith.
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * zoom);
  glow.addColorStop(0, renderAlpha(pal, pal.base300, 50));
  glow.addColorStop(1, renderAlpha(pal, pal.base, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  if (layers.grid) {
    // Altitude rings at 30° and 60° above the horizon.
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = renderAlpha(pal, pal.constellation, 14);
    ctx.lineWidth = 1;
    for (const alt of [30, 60]) {
      const rr = radiusForAltitude(alt);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Fainter rings below the horizon.
    ctx.strokeStyle = renderAlpha(pal, pal.constellation, 7);
    for (const alt of [-30, -60]) {
      const rr = radiusForAltitude(alt);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Azimuth spokes every 45°, reaching through the underground band.
    for (let az = 0; az < 360; az += 45) {
      const a = ((az + azOffset - 90) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx - Math.cos(a) * OUTER * zoom,
        cy + Math.sin(a) * OUTER * zoom,
      );
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Zenith tick.
    ctx.strokeStyle = renderAlpha(pal, pal.constellation, 24);
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
  }

  if (layers.horizon) {
    // Horizon.
    ctx.strokeStyle = renderAlpha(pal, pal.planet, 35);
    ctx.beginPath();
    ctx.arc(cx, cy, R * zoom, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal labels.
    ctx.font = `${Math.round(11 * labelScale)}px 'JetBrains Mono', monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = renderAlpha(pal, pal.planet, 70);
    const cardinals: Array<[string, number]> = [
      ["N", 0],
      ["E", 90],
      ["S", 180],
      ["W", 270],
    ];
    for (const [label, az] of cardinals) {
      const a = ((az + azOffset - 90) * Math.PI) / 180;
      ctx.fillText(
        label,
        cx - Math.cos(a) * (R * zoom + 9),
        cy + Math.sin(a) * (R * zoom + 9),
      );
    }
  }

  // Milky Way band (sampled from galactic coordinates) behind the stars.
  if (layers.milkyWay) {
    ctx.lineCap = "round";
    for (const ring of milkyWay) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        const a = ring[i];
        const b = ring[i + 1];
        if (!a || !b) continue;
        const below = !isAbove(a.alt) && !isAbove(b.alt);
        const [x1, y1] = project(a.alt, a.az);
        const [x2, y2] = project(b.alt, b.az);
        ctx.strokeStyle = renderAlpha(pal, pal.star, below ? 3 : 8);
        ctx.lineWidth = Math.max(3, 9 * pxPerDeg);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.lineCap = "butt";
  }

  if (layers.ecliptic) {
    // The ecliptic sweeps the zodiac; dashed so it reads as a guide.
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (let i = 0; i < eclipticPoints.length - 1; i += 1) {
      const a = eclipticPoints[i];
      const b = eclipticPoints[i + 1];
      if (!a || !b) continue;
      const below = !isAbove(a.alt) && !isAbove(b.alt);
      ctx.strokeStyle = renderAlpha(pal, pal.ecliptic, below ? 12 : 32);
      const [x1, y1] = project(a.alt, a.az);
      const [x2, y2] = project(b.alt, b.az);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Constellation stick figures, dimmed below the horizon.
  if (layers.constellations) {
    ctx.lineWidth = 1;
    for (const f of figures) {
      for (const stroke of f.strokes) {
        for (let i = 0; i < stroke.length - 1; i += 1) {
          const a = stroke[i];
          const b = stroke[i + 1];
          if (!a || !b) continue;
          const below = !isAbove(a.alt) && !isAbove(b.alt);
          ctx.strokeStyle = renderAlpha(
            pal,
            pal.constellation,
            below ? 13 : 40,
          );
          const [x1, y1] = project(a.alt, a.az);
          const [x2, y2] = project(b.alt, b.az);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
    }
  }

  const hits: HitTarget[] = [];
  const labels: LabelCandidate[] = [];

  // Sunward screen direction, used to orient phase discs.
  const sunPoint = scene.sun ? project(scene.sun.alt, scene.sun.az) : null;
  const sunAngleFor = (alt: number, az: number): number => {
    if (!sunPoint) return -Math.PI / 2;
    const [bx, by] = project(alt, az);
    const dx = sunPoint[0] - bx;
    const dy = sunPoint[1] - by;
    if (Math.hypot(dx, dy) < 1e-3) return -Math.PI / 2;
    return Math.atan2(dy, dx);
  };

  // Stars: batch the full catalog into eight paths (four magnitude tiers,
  // above/below horizon) instead of one path per star. Drag previews are CSS
  // rotations, but time-play still redraws this layer each tick.
  if (layers.stars) {
    const starScale = Math.min(1.6, 1 + (zoom - 1) * 0.25);
    const abovePaths = STAR_TIERS.map(() => new Path2D());
    const belowPaths = STAR_TIERS.map(() => new Path2D());
    for (const p of points) {
      const [x, y] = project(p.alt, p.az);
      const tierIndex = STAR_TIERS.findIndex((tier) => p.s.mag <= tier.maxMag);
      const tier = Math.max(0, tierIndex);
      const sizePx = (STAR_TIERS[tier]?.size ?? 1) * starScale;
      const path = isAbove(p.alt) ? abovePaths[tier] : belowPaths[tier];
      if (path) {
        path.moveTo(x + sizePx, y);
        path.arc(x, y, sizePx, 0, Math.PI * 2);
      }
      hits.push({
        id: p.s.id,
        x,
        y,
        r: Math.max(6, sizePx + 3),
        kind: "star",
        alt: p.alt,
        az: p.az,
      });
      if (isAbove(p.alt) && p.s.mag <= 1.2 && p.s.name) {
        labels.push({
          text: p.s.name,
          x: x + 6,
          y: y - 4,
          font: `${Math.round(10 * labelScale)}px 'DM Sans', sans-serif`,
          color: renderAlpha(pal, pal.star, 90),
          priority: 72 - p.s.mag * 6,
          align: "left",
          baseline: "middle",
        });
      }
    }
    for (let tier = 0; tier < STAR_TIERS.length; tier += 1) {
      const baseAlpha = STAR_TIERS[tier]?.alpha ?? 0.6;
      const above = abovePaths[tier];
      if (above) {
        ctx.fillStyle = renderAlpha(pal, pal.star, Math.round(baseAlpha * 100));
        ctx.fill(above);
      }
      const below = belowPaths[tier];
      if (below) {
        ctx.fillStyle = renderAlpha(
          pal,
          pal.star,
          Math.round(baseAlpha * 100 * 0.35),
        );
        ctx.fill(below);
      }
    }
  }

  // Deep-sky objects.
  if (layers.dso) {
    const dsoAlpha = 85;
    const dsoColor = renderAlpha(pal, pal.dso, dsoAlpha);
    ctx.strokeStyle = dsoColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of dsoPoints) {
      const [x, y] = project(p.alt, p.az);
      const s = 3;
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s, y);
      ctx.closePath();

      const mag = p.d.mag ?? null;
      hits.push({
        id: p.d.id,
        x,
        y,
        r: 7,
        kind: "dso",
        alt: p.alt,
        az: p.az,
      });

      // Only label the objects an observer can actually find by eye:
      // Messier entries and the brightest NGC/IC objects.
      const isMessier = /^M\d+/.test(p.d.desig);
      if (isAbove(p.alt) && (isMessier || (mag != null && mag <= 4.5))) {
        labels.push({
          text: p.d.desig,
          x: x + 6,
          y: y + 3,
          font: `${Math.round(9 * labelScale)}px 'JetBrains Mono', monospace`,
          color: renderAlpha(pal, pal.dso, 80),
          priority: isMessier ? 44 : 38,
          align: "left",
          baseline: "middle",
        });
      }
    }
    ctx.stroke();
  }

  // Planets (including dwarf planet Pluto). The disc is drawn with its
  // actual phase, lit toward the Sun.
  if (layers.solarSystem) {
    for (const p of scene.planets) {
      const [x, y] = project(p.alt, p.az);
      const radius = apparentRadiusPx(
        p.angularDiameterDeg,
        4.5,
        pxPerDeg,
      );
      const bodyDim = horizonDim(p.alt, horizonAltDeg);
      ctx.globalAlpha = bodyDim;
      drawPhaseDisc(ctx, x, y, radius, p.phaseFraction, sunAngleFor(p.alt, p.az), {
        dark: renderAlpha(pal, pal.base300, 92),
        light: renderAlpha(pal, pal.planet, 100),
      });
      ctx.globalAlpha = 1;

      hits.push({
        id: `planet/${p.name.toLowerCase()}`,
        x,
        y,
        r: 9,
        kind: "planet",
        alt: p.alt,
        az: p.az,
      });
      if (isAbove(p.alt)) {
        labels.push({
          text: p.name,
          x: x + 8,
          y: y + 1,
          font: `600 ${Math.round(11 * labelScale)}px 'DM Sans', sans-serif`,
          color: renderAlpha(pal, pal.planet, 95),
          priority: isDwarfPlanet(p.name) ? 90 : 95,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Sun.
  if (layers.solarSystem && scene.sun) {
    const sun = scene.sun;
    const [x, y] = project(sun.alt, sun.az);
    const radius = apparentRadiusPx(sun.angularDiameterDeg, 7, pxPerDeg);
    ctx.globalAlpha = horizonDim(sun.alt, horizonAltDeg);
    ctx.fillStyle = renderAlpha(pal, pal.planet, 95);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    hits.push({
      id: "planet/sun",
      x,
      y,
      r: 10,
      kind: "sun",
      alt: sun.alt,
      az: sun.az,
    });
    if (isAbove(sun.alt)) {
      labels.push({
        text: "Sun",
        x: x + 11,
        y: y + 1,
        font: `600 ${Math.round(11 * labelScale)}px 'DM Sans', sans-serif`,
        color: renderAlpha(pal, pal.planet, 95),
        priority: 100,
        align: "left",
        baseline: "middle",
      });
    }
  }

  // Moon, drawn with the current phase.
  if (layers.solarSystem && scene.moon) {
    const moon = scene.moon;
    const [x, y] = project(moon.alt, moon.az);
    const radius = apparentRadiusPx(
      moon.angularDiameterDeg,
      5.5,
      pxPerDeg,
    );
    ctx.globalAlpha = horizonDim(moon.alt, horizonAltDeg);
    drawPhaseDisc(
      ctx,
      x,
      y,
      radius,
      moon.phaseFraction,
      sunAngleFor(moon.alt, moon.az),
      {
        dark: renderAlpha(pal, pal.base300, 95),
        light: renderAlpha(pal, pal.moon, 98),
        outline: renderAlpha(pal, pal.constellation, 35),
      },
    );
    ctx.globalAlpha = 1;
    hits.push({
      id: "planet/moon",
      x,
      y,
      r: 9,
      kind: "moon",
      alt: moon.alt,
      az: moon.az,
    });
    if (isAbove(moon.alt)) {
      labels.push({
        text: "Moon",
        x: x + 9,
        y: y + 1,
        font: `600 ${Math.round(11 * labelScale)}px 'DM Sans', sans-serif`,
        color: renderAlpha(pal, pal.moon, 95),
        priority: 99,
        align: "left",
        baseline: "middle",
      });
    }
  }

  // Planetary moons (JPL mean elements), drawn close to their parents.
  if (layers.solarSystem) {
    for (const m of scene.moons) {
      const [x, y] = project(m.alt, m.az);
      const radius = apparentRadiusPx(m.angularDiameterDeg, 1.8, pxPerDeg);
      ctx.globalAlpha = horizonDim(m.alt, horizonAltDeg);
      drawPhaseDisc(ctx, x, y, radius, m.phaseFraction, sunAngleFor(m.alt, m.az), {
        dark: renderAlpha(pal, pal.base300, 80),
        light: renderAlpha(pal, pal.moon, 92),
        outline: renderAlpha(pal, pal.constellation, 28),
      });
      ctx.globalAlpha = 1;
      hits.push({
        id: m.id,
        x,
        y,
        r: 8,
        kind: "satellite",
        alt: m.alt,
        az: m.az,
      });
      if (isAbove(m.alt) && zoom >= 1.35) {
        labels.push({
          text: m.name,
          x: x + 6,
          y: y - 3,
          font: `${Math.round(9 * labelScale)}px 'DM Sans', sans-serif`,
          color: renderAlpha(pal, pal.moon, 78),
          priority: 54,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Meteor-shower radiants.
  if (layers.meteors) {
    for (const p of showerPoints) {
      const [x, y] = project(p.alt, p.az);
      ctx.globalAlpha = horizonDim(p.alt, horizonAltDeg);
      drawRadiant(ctx, x, y, pal);
      ctx.globalAlpha = 1;
      hits.push({
        id: p.s.id,
        x,
        y,
        r: 10,
        kind: "shower",
        alt: p.alt,
        az: p.az,
      });
      if (isAbove(p.alt)) {
        labels.push({
          text: p.s.name,
          x: x + 10,
          y: y - 4,
          font: `${Math.round(10 * labelScale)}px 'DM Sans', sans-serif`,
          color: renderAlpha(pal, pal.radiant, 90),
          priority: 58,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Custom RA/Dec targets from search: crosshair marker at the requested point.
  for (const coord of scene.coords) {
    const [x, y] = project(coord.alt, coord.az);
    const dim = horizonDim(coord.alt, horizonAltDeg);
    ctx.globalAlpha = dim;
    ctx.strokeStyle = renderAlpha(pal, pal.planet, 92);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x - 4, y);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 12, y);
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x, y - 4);
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y + 12);
    ctx.stroke();
    ctx.globalAlpha = 1;
    hits.push({
      id: coord.id,
      x,
      y,
      r: 12,
      kind: "coordinate",
      alt: coord.alt,
      az: coord.az,
    });
    if (isAbove(coord.alt)) {
      labels.push({
        text: "Target",
        x: x + 12,
        y: y,
        font: `${Math.round(10 * labelScale)}px 'JetBrains Mono', monospace`,
        color: renderAlpha(pal, pal.planet, 90),
        priority: 88,
        align: "left",
        baseline: "middle",
      });
    }
  }

  // Constellation names last — they yield to everything else.
  if (layers.constellations) {
    for (const f of figures) {
      if (f.label.alt - horizonAltDeg <= 15) continue;
      const [x, y] = project(f.label.alt, f.label.az);
      labels.push({
        text: constellationName(f.c.id, f.c.name),
        x,
        y: y - 7,
        font: `${Math.round(10 * labelScale)}px 'DM Sans', sans-serif`,
        color: renderAlpha(pal, pal.constellation, 72),
        priority: 50,
        align: "center",
        baseline: "bottom",
      });
    }
  }

  // Greedy collision-aware label placement. High priority wins;
  // anything that would overlap an already-placed label is dropped.
  labels.sort((a, b) => b.priority - a.priority);
  const placed: Array<[number, number, number, number]> = [];
  const offsets: Array<[number, number]> = [
    [0, 0],
    [0, -11],
    [0, 11],
    [-12, 0],
    [12, 0],
    [-12, -11],
    [12, -11],
    [-12, 11],
    [12, 11],
  ];
  for (const l of labels) {
    ctx.font = l.font;
    const w = ctx.measureText(l.text).width;
    const h = parseInt(l.font.match(/(\d+)px/)?.[1] ?? "9", 10);
    let spot: [number, number] | null = null;
    for (const [ox, oy] of offsets) {
      const lx = l.x + ox;
      const ly = l.y + oy;
      let x0 = lx;
      if (l.align === "center") x0 -= w / 2;
      else if (l.align === "right") x0 -= w;
      let y0 = ly - h / 2;
      if (l.baseline === "bottom") y0 = ly - h;
      else if (l.baseline === "top") y0 = ly;
      const pad = 2;
      const box: [number, number, number, number] = [
        x0 - pad,
        y0 - pad,
        x0 + w + pad,
        y0 + h + pad,
      ];
      if (box[0] < 0 || box[1] < 0 || box[2] > size || box[3] > size) continue;
      if (
        placed.some(
          (b) =>
            !(
              box[2] < b[0] ||
              box[0] > b[2] ||
              box[3] < b[1] ||
              box[1] > b[3]
            ),
        )
      ) {
        continue;
      }
      spot = [lx, ly];
      placed.push(box);
      break;
    }
    if (!spot) continue;

    ctx.textAlign = l.align;
    ctx.textBaseline = l.baseline;
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = renderAlpha(pal, pal.base, 90);
    ctx.strokeText(l.text, spot[0], spot[1]);
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, spot[0], spot[1]);
  }

  return hits;
}

function drawOverlayLayer(
  ctx: CanvasRenderingContext2D,
  {
    size,
    hoverId,
    selectedId,
    hits,
    pal,
    describe,
  }: {
    size: number;
    hoverId: string | null;
    selectedId: string | null;
    hits: HitTarget[];
    pal: SkyPalette;
    describe: (hit: HitTarget) => HitDescription;
  },
) {
  // Centre crosshair: marks the zenith on the planisphere.
  ctx.strokeStyle = renderAlpha(pal, pal.planet, 42);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size / 2 - 11, size / 2);
  ctx.lineTo(size / 2 - 7, size / 2);
  ctx.moveTo(size / 2 + 7, size / 2);
  ctx.lineTo(size / 2 + 11, size / 2);
  ctx.moveTo(size / 2, size / 2 - 11);
  ctx.lineTo(size / 2, size / 2 - 7);
  ctx.moveTo(size / 2, size / 2 + 7);
  ctx.lineTo(size / 2, size / 2 + 11);
  ctx.stroke();

  const drawRing = (id: string): HitTarget | null => {
    const target = hits.find((t) => t.id === id);
    if (!target) return null;
    ctx.strokeStyle = renderAlpha(pal, pal.planet, 90);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(target.x, target.y, Math.max(target.r + 2, 8), 0, Math.PI * 2);
    ctx.stroke();
    return target;
  };

  // Keep the selected object marked even when the pointer is elsewhere.
  if (selectedId && selectedId !== hoverId) drawRing(selectedId);

  if (!hoverId) return;
  const target = drawRing(hoverId);
  if (!target) return;
  const { name: title, detail: sub } = describe(target);

  ctx.font = "600 11px 'DM Sans', sans-serif";
  const tw = ctx.measureText(title).width;
  ctx.font = "9px 'JetBrains Mono', monospace";
  const sw = sub ? ctx.measureText(sub).width : 0;

  const padX = 8;
  const padY = 6;
  const gap = 4;
  const bw = Math.max(tw, sw) + padX * 2;
  const bh = (sub ? 11 + gap + 9 : 11) + padY * 2;

  let bx = target.x + 12;
  let by = target.y - bh - 10;
  if (bx + bw > size - 4) bx = target.x - bw - 12;
  if (by < 4) by = target.y + 12;
  bx = Math.max(4, Math.min(bx, size - bw - 4));
  by = Math.max(4, Math.min(by, size - bh - 4));

  roundRect(ctx, bx, by, bw, bh, 7);
  ctx.fillStyle = renderAlpha(pal, pal.base200, 96);
  ctx.fill();
  ctx.strokeStyle = renderAlpha(pal, pal.constellation, 30);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = renderAlpha(pal, pal.star, 98);
  ctx.font = "600 11px 'DM Sans', sans-serif";
  ctx.fillText(title, bx + padX, by + padY);
  if (sub) {
    ctx.fillStyle = renderAlpha(pal, pal.constellation, 95);
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillText(sub, bx + padX, by + padY + 11 + gap);
  }
}

export default function SkyMapView({
  stars,
  constellations,
  dso,
  showers,
  planets,
  sun,
  moon,
  moons = [],
  latitude,
  longitude,
  elevationM = 0,
  now,
  layers,
  selectedId,
  focus = null,
  nightMode = false,
  dim = 1,
  onSelect,
  fullscreen = false,
  onToggleFullscreen,
}: SkyMapViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const hitRef = useRef<HitTarget[]>([]);
  const dragRef = useRef<{
    x: number;
    lastX: number;
    lastT: number;
    az: number;
    moved: boolean;
    velocity: number;
  } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const previewRef = useRef(0);
  const activeBaseRef = useRef(0);
  const animRef = useRef(0);
  const zoomRef = useRef(1);
  const zoomRafRef = useRef(0);

  const [azOffset, setAzOffset] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState(0);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const azRef = useRef(azOffset);
  const hoverRef = useRef(hoverId);

  useEffect(() => {
    azRef.current = azOffset;
  }, [azOffset]);
  useEffect(() => {
    hoverRef.current = hoverId;
  }, [hoverId]);

  const palette = useMemo(
    () => skyRenderPalette(nightMode, dim),
    [nightMode, dim],
  );
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  const frame = useMemo(
    () => createHorizonFrame(now, latitude, longitude, elevationM),
    [now, latitude, longitude, elevationM],
  );

  const points = useMemo(
    () =>
      stars.map((s) => ({ s, ...frame.fromJ2000(s.ra, s.dec) })),
    [stars, frame],
  );

  const figures = useMemo(
    () =>
      constellations.map((c) => {
        const label = frame.fromJ2000(c.label_ra, c.label_dec);
        const strokes = c.strokes.map((stroke) =>
          stroke.map(([ra, dec]) => frame.fromJ2000(ra, dec)),
        );
        return { c, label, strokes };
      }),
    [constellations, frame],
  );

  const dsoPoints = useMemo(
    () => dso.map((d) => ({ d, ...frame.fromJ2000(d.ra, d.dec) })),
    [dso, frame],
  );

  const showerPoints = useMemo(
    () => showers.map((s) => ({ s, ...frame.fromJ2000(s.ra, s.dec) })),
    [showers, frame],
  );

  const eclipticPoints = useMemo(() => frame.ecliptic(2), [frame]);

  const milkyWay = useMemo(
    () =>
      MILKY_WAY_RINGS.map((ring) =>
        ring.map(({ ra, dec }) => frame.fromJ2000(ra, dec)),
      ),
    [frame],
  );

  const catalogLookup = useMemo(() => {
    const map = new Map<
      string,
      | { kind: "star"; star: SkyStar }
      | { kind: "dso"; dso: SkyDso }
      | { kind: "shower"; shower: SkyShower }
    >();
    for (const star of stars) map.set(star.id, { kind: "star", star });
    for (const object of dso) map.set(object.id, { kind: "dso", dso: object });
    for (const shower of showers) {
      map.set(shower.id, { kind: "shower", shower });
    }
    return map;
  }, [stars, dso, showers]);

  const coordIds = useMemo(() => {
    const ids: string[] = [];
    if (selectedId?.startsWith("coord/")) ids.push(selectedId);
    if (focus?.id.startsWith("coord/") && !ids.includes(focus.id)) {
      ids.push(focus.id);
    }
    return ids;
  }, [selectedId, focus]);

  const coords = useMemo<CoordinateTarget[]>(() => {
    const list: CoordinateTarget[] = [];
    for (const id of coordIds) {
      const coord = coordinatesFromId(id);
      if (!coord) continue;
      const position = frame.fromJ2000(coord.ra, coord.dec);
      list.push({
        id,
        alt: position.alt,
        az: position.az,
        ra: coord.ra,
        dec: coord.dec,
      });
    }
    return list;
  }, [coordIds, frame]);

  const scene: DrawScene = useMemo(
    () => ({ planets, sun, moon, moons, coords }),
    [planets, sun, moon, moons, coords],
  );
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const describeHit = useCallback(
    (hit: HitTarget): HitDescription => {
      if (hit.kind === "star") {
        const item = catalogLookup.get(hit.id);
        if (item?.kind === "star") {
          return {
            name: starLabel(item.star.name, hit.id),
            detail: `Star · mag ${item.star.mag.toFixed(1)}`,
          };
        }
      }
      if (hit.kind === "dso") {
        const item = catalogLookup.get(hit.id);
        if (item?.kind === "dso") {
          const mag = item.dso.mag;
          return {
            name: item.dso.name
              ? titleCase(item.dso.name)
              : item.dso.desig,
            detail: `${dsoTypeLabel(item.dso.type)}${
              mag != null ? ` · mag ${mag.toFixed(1)}` : ""
            }`,
          };
        }
      }
      if (hit.kind === "shower") {
        const item = catalogLookup.get(hit.id);
        if (item?.kind === "shower") {
          return {
            name: item.shower.name,
            detail: showerSummary(item.shower.activity),
          };
        }
      }
      const live = sceneRef.current;
      if (hit.kind === "planet") {
        const planet = live.planets.find(
          (p) => `planet/${p.name.toLowerCase()}` === hit.id,
        );
        if (planet) {
          return {
            name: planet.name,
            detail: `${isDwarfPlanet(planet.name) ? "Dwarf planet" : "Planet"} · alt ${Math.round(
              planet.alt,
            )}° · az ${Math.round(planet.az)}°`,
          };
        }
      }
      if (hit.kind === "satellite") {
        const satellite = live.moons.find((m) => m.id === hit.id);
        if (satellite) {
          return {
            name: satellite.name,
            detail: `Moon of ${titleCase(satellite.parent)} · alt ${Math.round(
              satellite.alt,
            )}° · az ${Math.round(satellite.az)}°`,
          };
        }
      }
      if (hit.kind === "sun" && live.sun) {
        return {
          name: "Sun",
          detail: `alt ${Math.round(live.sun.alt)}° · az ${Math.round(
            live.sun.az,
          )}°`,
        };
      }
      if (hit.kind === "moon" && live.moon) {
        return {
          name: "Moon",
          detail: `alt ${Math.round(live.moon.alt)}° · az ${Math.round(
            live.moon.az,
          )}° · ${Math.round(live.moon.phaseFraction * 100)}% lit`,
        };
      }
      if (hit.kind === "coordinate") {
        const target = live.coords.find((item) => item.id === hit.id);
        if (target) {
          return {
            name: "Sky coordinates",
            detail: `RA ${formatRa(target.ra)} · Dec ${formatDec(target.dec)}`,
          };
        }
      }
      return { name: hit.id, detail: "" };
    },
    [catalogLookup],
  );

  const applyPreviewTransform = useCallback((delta: number) => {
    previewRef.current = delta;
    const base = baseRef.current;
    const overlay = overlayRef.current;
    if (base) {
      base.style.transform = delta ? `rotate(${-delta}deg)` : "";
    }
    if (overlay) overlay.style.opacity = delta ? "0" : "1";
  }, []);

  const finishPreview = useCallback(() => {
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = 0;
    }
    const delta = previewRef.current;
    const base = activeBaseRef.current;
    if (delta === 0) return;
    applyPreviewTransform(0);
    const next = normalizeAz(base + delta);
    azRef.current = next;
    setAzOffset(next);
  }, [applyPreviewTransform]);

  const paintOverlay = useCallback(() => {
    const canvas = overlayRef.current;
    if (!canvas || size === 0) return;
    const ctx = prepareCanvas(canvas, size);
    if (!ctx) return;
    drawOverlayLayer(ctx, {
      size,
      hoverId: hoverRef.current,
      selectedId,
      hits: hitRef.current,
      pal: paletteRef.current,
      describe: describeHit,
    });
  }, [size, selectedId, describeHit]);

  const paintOverlayRef = useRef(paintOverlay);
  paintOverlayRef.current = paintOverlay;

  // Keep the canvas square and in sync with its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setSize((prev) => (prev === w ? prev : w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // ── Base layer: sky, figures, stars, static labels ──────────────
  useLayoutEffect(() => {
    const canvas = baseRef.current;
    if (!canvas || size === 0) return;
    const ctx = prepareCanvas(canvas, size);
    if (!ctx) return;
    hitRef.current = drawBaseLayer(ctx, {
      size,
      azOffset,
      zoom,
      layers,
      pal: palette,
      points,
      figures,
      dsoPoints,
      showerPoints,
      eclipticPoints,
      milkyWay,
      scene,
      horizonAltDeg: frame.horizonAltDeg,
    });
    paintOverlayRef.current();
  }, [
    points,
    figures,
    dsoPoints,
    planets,
    moons,
    showerPoints,
    eclipticPoints,
    milkyWay,
    sun,
    moon,
    scene,
    layers,
    azOffset,
    zoom,
    size,
    frame,
    palette,
  ]);

  // Overlay repaint when hover/selection/palette changes (not on every tick).
  useLayoutEffect(() => {
    paintOverlay();
  }, [hoverId, selectedId, palette, paintOverlay]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Wheel zoom (native listener so the page doesn't scroll).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const scheduleZoom = (next: number) => {
      zoomRef.current = clampZoom(next);
      if (zoomRafRef.current) return;
      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = 0;
        setZoom(zoomRef.current);
      });
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      scheduleZoom(zoomRef.current * (event.deltaY > 0 ? 0.9 : 1.1));
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("wheel", onWheel);
      if (zoomRafRef.current) cancelAnimationFrame(zoomRafRef.current);
    };
  }, []);

  // Clean up animations on unmount.
  useEffect(
    () => () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (zoomRafRef.current) cancelAnimationFrame(zoomRafRef.current);
    },
    [],
  );

  // Search / find-in-sky: rotate so the target's azimuth sits at the top.
  useEffect(() => {
    if (!focus) return;
    const hit = hitRef.current.find((item) => item.id === focus.id);
    if (!hit) return;
    finishPreview();
    const base = azRef.current;
    const target = -hit.az;
    const delta = ((target - base + 540) % 360) - 180;
    if (Math.abs(delta) < 0.5) return;
    activeBaseRef.current = base;
    const start = performance.now();
    const duration = 320;
    const step = (time: number) => {
      const t = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      applyPreviewTransform(delta * eased);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = 0;
        applyPreviewTransform(0);
        const next = normalizeAz(base + delta);
        azRef.current = next;
        setAzOffset(next);
      }
    };
    animRef.current = requestAnimationFrame(step);
    return () => {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
        animRef.current = 0;
      }
    };
  }, [focus, applyPreviewTransform, finishPreview]);

  const pickTarget = (clientX: number, clientY: number): HitTarget | null => {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: HitTarget | null = null;
    let bestD = Infinity;
    for (const t of hitRef.current) {
      const d = Math.hypot(px - t.x, py - t.y);
      if (d <= t.r + 2 && d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  };

  const updateHover = (id: string | null) => {
    if (hoverRef.current === id) return;
    hoverRef.current = id;
    setHoverId(id);
  };

  const startInertia = (
    baseAz: number,
    startDelta: number,
    velocity: number,
  ) => {
    activeBaseRef.current = baseAz;
    let current = startDelta;
    let vel = velocity;
    let last = performance.now();
    const step = (time: number) => {
      const dt = Math.min(48, Math.max(0, time - last));
      last = time;
      current += vel * dt;
      vel *= Math.pow(0.94, dt / 16);
      applyPreviewTransform(current);
      if (Math.abs(vel) > 0.002) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = 0;
        applyPreviewTransform(0);
        const next = normalizeAz(baseAz + current);
        azRef.current = next;
        setAzOffset(next);
      }
    };
    animRef.current = requestAnimationFrame(step);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    finishPreview();
    updateHover(null);
    if (pointersRef.current.size === 2) {
      dragRef.current = null;
      const [first, second] = [...pointersRef.current.values()];
      if (first && second) {
        pinchRef.current = {
          distance: Math.max(
            1,
            Math.hypot(first.x - second.x, first.y - second.y),
          ),
          zoom: zoomRef.current,
        };
      }
      return;
    }
    dragRef.current = {
      x: event.clientX,
      lastX: event.clientX,
      lastT: performance.now(),
      az: azRef.current,
      moved: false,
      velocity: 0,
    };
    pinchRef.current = null;
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [first, second] = [...pointersRef.current.values()];
      if (first && second) {
        const distance = Math.max(
          1,
          Math.hypot(first.x - second.x, first.y - second.y),
        );
        const next = clampZoom(
          pinchRef.current.zoom * (distance / pinchRef.current.distance),
        );
        zoomRef.current = next;
        if (!zoomRafRef.current) {
          zoomRafRef.current = requestAnimationFrame(() => {
            zoomRafRef.current = 0;
            setZoom(zoomRef.current);
          });
        }
      }
      return;
    }
    const drag = dragRef.current;
    if (drag) {
      const dx = event.clientX - drag.x;
      if (Math.abs(dx) > 2) drag.moved = true;
      const delta = -dx * 0.4;
      const nowMs = performance.now();
      const dt = nowMs - drag.lastT;
      if (dt > 0) {
        const stepVelocity =
          (-(event.clientX - drag.lastX) * 0.4) / dt;
        drag.velocity = drag.velocity * 0.7 + stepVelocity * 0.3;
      }
      drag.lastX = event.clientX;
      drag.lastT = nowMs;
      activeBaseRef.current = drag.az;
      applyPreviewTransform(delta);
      return;
    }
    const target = pickTarget(event.clientX, event.clientY);
    updateHover(target?.id ?? null);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    const drag = dragRef.current;
    dragRef.current = null;
    if (drag) {
      if (!drag.moved) {
        // Tap (no drag) identifies the object under the finger.
        const target = pickTarget(event.clientX, event.clientY);
        updateHover(target?.id ?? null);
        onSelect(target?.id ?? null);
        applyPreviewTransform(0);
      } else if (Math.abs(drag.velocity) > 0.02) {
        startInertia(drag.az, previewRef.current, drag.velocity);
      } else {
        const delta = previewRef.current;
        applyPreviewTransform(0);
        const next = normalizeAz(drag.az + delta);
        azRef.current = next;
        setAzOffset(next);
      }
    }

    if (pointersRef.current.size === 1) {
      const remaining = [...pointersRef.current.values()][0];
      if (remaining) {
        dragRef.current = {
          x: remaining.x,
          lastX: remaining.x,
          lastT: performance.now(),
          az: azRef.current,
          moved: true,
          velocity: 0,
        };
      }
    }
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) {
      dragRef.current = null;
      pinchRef.current = null;
      finishPreview();
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setAzOffset((v) => normalizeAz(v + 5));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setAzOffset((v) => normalizeAz(v - 5));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      setZoom((v) => clampZoom(v * 1.15));
    } else if (event.key === "-") {
      event.preventDefault();
      setZoom((v) => clampZoom(v / 1.15));
    } else if (event.key === "Escape") {
      updateHover(null);
      onSelect(null);
    }
  };

  return (
    <div
      className={
        fullscreen
          ? "flex h-full w-full items-center justify-center"
          : undefined
      }
    >
      <div
        className={`relative ${
          fullscreen ? "sky-fullscreen-square" : "mx-auto w-full max-w-4xl"
        }`}
      >
        <div
          ref={wrapRef}
          className={`relative aspect-square w-full cursor-grab touch-none overflow-hidden border-base-content/10 active:cursor-grabbing ${
            fullscreen ? "rounded-none border-0" : "rounded-box border"
          }`}
          style={{ backgroundColor: palette.base }}
          role="img"
          aria-label={`Sky map for this location: ${points.length} stars, ${dsoPoints.length} deep-sky objects, ${planets.length} planets, ${moons.length} moons, ${showerPoints.length} meteor radiants. Below-horizon objects are dimmed. Drag or arrow keys rotate; pinch or scroll to zoom; hover or tap to identify.`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
          onPointerLeave={() => {
            if (!dragRef.current) updateHover(null);
          }}
        >
          <canvas
            ref={baseRef}
            className="absolute inset-0 h-full w-full"
            style={{ transformOrigin: "center" }}
          />
          <canvas
            ref={overlayRef}
            className="absolute inset-0 h-full w-full"
          />

          <div
            className="absolute right-3 bottom-3 flex flex-col gap-1.5"
            onPointerDown={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((v) => clampZoom(v * 1.25))}
              disabled={zoom >= MAX_ZOOM - 0.001}
              className="btn btn-circle btn-sm pointer-events-auto h-11 w-11 bg-base-200/85 sm:h-8 sm:w-8"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((v) => clampZoom(v / 1.25))}
              disabled={zoom <= MIN_ZOOM + 0.001}
              className="btn btn-circle btn-sm pointer-events-auto h-11 w-11 bg-base-200/85 sm:h-8 sm:w-8"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="pointer-events-none text-center font-mono text-xs text-base-content/70">
              {Math.round(zoom * 100)}%
            </span>
          </div>
        </div>

        {onToggleFullscreen && (
          <SkyFullscreenButton
            active={fullscreen}
            onToggle={onToggleFullscreen}
          />
        )}
      </div>
      {!fullscreen && (
        <p className="text-base-content/60 mt-2 text-center text-xs">
          {points.length} stars · {figures.length} constellations ·{" "}
          {dsoPoints.length} deep-sky objects · {planets.length} solar system ·{" "}
          {moons.length} moons · {showerPoints.length} meteor radiants ·
          below-horizon objects dimmed
        </p>
      )}
    </div>
  );
}
