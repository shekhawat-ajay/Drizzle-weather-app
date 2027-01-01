import { useEffect, useMemo, useRef, useState } from "react";
import { createHorizonFrame } from "./skyMath";
import {
  constellationName,
  dsoTypeLabel,
  showerSummary,
  starLabel,
  titleCase,
} from "./display";
import { drawPhaseDisc } from "./phase";
import { apparentRadiusPx, horizonDim } from "./horizon";
import { alpha as withAlpha } from "@/utils/chartPalette";
import { skyPalette } from "./skyPalette";
import SkyFullscreenButton from "./SkyFullscreenButton";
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
  latitude: number;
  longitude: number;
  elevationM?: number;
  now: Date;
  layers: SkyLayers;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

interface HitTarget {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: "star" | "dso" | "planet" | "sun" | "moon" | "shower";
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
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  return ctx;
}

/** Small "radiating" marker for a meteor-shower radiant. */
function drawRadiant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = withAlpha(skyPalette().radiant, 90);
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

type SkyStarPoint = { s: SkyStar; alt: number; az: number };
type SkyDsoPoint = { d: SkyDso; alt: number; az: number };
type SkyShowerPoint = { s: SkyShower; alt: number; az: number };
type SkyFigure = {
  c: SkyConstellation;
  label: { alt: number; az: number };
  strokes: { alt: number; az: number }[][];
};

function drawBaseLayer(
  ctx: CanvasRenderingContext2D,
  {
    size,
    azOffset,
    layers,
    points,
    figures,
    dsoPoints,
    showerPoints,
    eclipticPoints,
    planets,
    sun,
    moon,
    horizonAltDeg,
  }: {
    size: number;
    azOffset: number;
    layers: SkyLayers;
    points: SkyStarPoint[];
    figures: SkyFigure[];
    dsoPoints: SkyDsoPoint[];
    showerPoints: SkyShowerPoint[];
    eclipticPoints: { alt: number; az: number }[];
    planets: SkyPlanet[];
    sun: SkySun | null;
    moon: SkyMoon | null;
    horizonAltDeg: number;
  },
): HitTarget[] {
  const sky = skyPalette();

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
    if (alt >= horizonAltDeg) {
      return ((90 - alt) / aboveSpan) * R;
    }
    return (
      R +
      Math.sqrt(Math.max(0, Math.min(90, horizonAltDeg - alt)) / 90) * UNDER
    );
  };
  const project = (alt: number, az: number): [number, number] => {
    const r = radiusForAltitude(alt);
    const a = ((az + azOffset - 90) * Math.PI) / 180;
    return [cx - Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const pxPerDeg = R / aboveSpan;
  const isAbove = (alt: number): boolean => alt > horizonAltDeg;

  // Soft centre glow so the eye reads the zenith.
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  glow.addColorStop(0, withAlpha(sky.base300, 50));
  glow.addColorStop(1, withAlpha(sky.base, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  if (layers.grid) {
    // Altitude rings at 30° and 60° above the horizon.
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = withAlpha(sky.constellation, 14);
    ctx.lineWidth = 1;
    for (const alt of [30, 60]) {
      const rr = radiusForAltitude(alt);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Fainter rings below the horizon.
    ctx.strokeStyle = withAlpha(sky.constellation, 7);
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
      ctx.lineTo(cx - Math.cos(a) * OUTER, cy + Math.sin(a) * OUTER);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Zenith tick.
    ctx.strokeStyle = withAlpha(sky.constellation, 24);
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
  }

  if (layers.horizon) {
    // Horizon.
    ctx.strokeStyle = withAlpha(sky.planet, 35);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal labels.
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = withAlpha(sky.planet, 70);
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
        cx - Math.cos(a) * (R + 9),
        cy + Math.sin(a) * (R + 9),
      );
    }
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
      ctx.strokeStyle = withAlpha(sky.ecliptic, below ? 12 : 32);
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
          ctx.strokeStyle = withAlpha(sky.constellation, below ? 13 : 40);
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
  const sunPoint = sun ? project(sun.alt, sun.az) : null;
  const sunAngleFor = (alt: number, az: number): number => {
    if (!sunPoint) return -Math.PI / 2;
    const [bx, by] = project(alt, az);
    const dx = sunPoint[0] - bx;
    const dy = sunPoint[1] - by;
    if (Math.hypot(dx, dy) < 1e-3) return -Math.PI / 2;
    return Math.atan2(dy, dx);
  };

  // Stars.
  if (layers.stars) {
    for (const p of points) {
      const [x, y] = project(p.alt, p.az);
      const sizePx =
        p.s.mag <= 1 ? 2.4 : p.s.mag <= 2 ? 1.9 : p.s.mag <= 3 ? 1.4 : 1.0;
      const alpha =
        (p.s.mag <= 2 ? 0.95 : p.s.mag <= 3 ? 0.8 : 0.6) *
        horizonDim(p.alt, horizonAltDeg);
      ctx.fillStyle = withAlpha(sky.star, alpha * 100);
      ctx.beginPath();
      ctx.arc(x, y, sizePx, 0, Math.PI * 2);
      ctx.fill();

      hits.push({
        id: p.s.id,
        x,
        y,
        r: Math.max(6, sizePx + 3),
        kind: "star",
        name: starLabel(p.s.name, p.s.id),
        detail: `Star · mag ${p.s.mag.toFixed(1)}`,
      });

      if (isAbove(p.alt) && p.s.mag <= 1.2 && p.s.name) {
        labels.push({
          text: p.s.name,
          x: x + 6,
          y: y - 4,
          font: "10px 'DM Sans', sans-serif",
          color: withAlpha(sky.star, 90),
          priority: 72 - p.s.mag * 6,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Deep-sky objects.
  if (layers.dso) {
    for (const p of dsoPoints) {
      const [x, y] = project(p.alt, p.az);
      ctx.strokeStyle = withAlpha(sky.dso, 85 * horizonDim(p.alt, horizonAltDeg));
      ctx.lineWidth = 1;
      const s = 3;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s, y);
      ctx.closePath();
      ctx.stroke();

      const mag = p.d.mag ?? null;
      hits.push({
        id: p.d.id,
        x,
        y,
        r: 7,
        kind: "dso",
        name: p.d.name ? titleCase(p.d.name) : p.d.desig,
        detail: `${dsoTypeLabel(p.d.type)}${mag != null ? ` · mag ${mag.toFixed(1)}` : ""}`,
      });

      // Only label the objects an observer can actually find by eye:
      // Messier entries and the brightest NGC/IC objects.
      const isMessier = /^M\d+/.test(p.d.desig);
      if (isAbove(p.alt) && (isMessier || (mag != null && mag <= 4.5))) {
        labels.push({
          text: p.d.desig,
          x: x + 6,
          y: y + 3,
          font: "9px 'JetBrains Mono', monospace",
          color: withAlpha(sky.dso, 80),
          priority: isMessier ? 44 : 38,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Planets. The disc is drawn with its actual phase, lit toward the Sun.
  if (layers.solarSystem) {
    for (const p of planets) {
      const [x, y] = project(p.alt, p.az);
      const radius = apparentRadiusPx(
        p.angularDiameterDeg,
        4.5,
        pxPerDeg,
      );
      const dim = horizonDim(p.alt, horizonAltDeg);
      ctx.globalAlpha = dim;
      drawPhaseDisc(
        ctx,
        x,
        y,
        radius,
        p.phaseFraction,
        sunAngleFor(p.alt, p.az),
        {
          dark: withAlpha(sky.base300, 92),
          light: sky.planet,
        },
      );
      ctx.globalAlpha = 1;

      hits.push({
        id: `planet/${p.name.toLowerCase()}`,
        x,
        y,
        r: 9,
        kind: "planet",
        name: p.name,
        detail: `Planet · alt ${Math.round(p.alt)}° · az ${Math.round(p.az)}°`,
      });
      if (isAbove(p.alt)) {
        labels.push({
          text: p.name,
          x: x + 8,
          y: y + 1,
          font: "600 11px 'DM Sans', sans-serif",
          color: withAlpha(sky.planet, 95),
          priority: 95,
          align: "left",
          baseline: "middle",
        });
      }
    }
  }

  // Sun.
  if (layers.solarSystem && sun) {
    const [x, y] = project(sun.alt, sun.az);
    const radius = apparentRadiusPx(
      sun.angularDiameterDeg,
      7,
      pxPerDeg,
    );
    ctx.globalAlpha = horizonDim(sun.alt, horizonAltDeg);
    ctx.fillStyle = withAlpha(sky.planet, 95);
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
      name: "Sun",
      detail: `alt ${Math.round(sun.alt)}° · az ${Math.round(sun.az)}°`,
    });
    if (isAbove(sun.alt)) {
      labels.push({
        text: "Sun",
        x: x + 11,
        y: y + 1,
        font: "600 11px 'DM Sans', sans-serif",
        color: withAlpha(sky.planet, 95),
        priority: 100,
        align: "left",
        baseline: "middle",
      });
    }
  }

  // Moon, drawn with the current phase.
  if (layers.solarSystem && moon) {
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
        dark: withAlpha(sky.base300, 95),
        light: withAlpha(sky.moon, 98),
        outline: withAlpha(sky.constellation, 35),
      },
    );
    ctx.globalAlpha = 1;
    hits.push({
      id: "planet/moon",
      x,
      y,
      r: 9,
      kind: "moon",
      name: "Moon",
      detail: `alt ${Math.round(moon.alt)}° · az ${Math.round(
        moon.az,
      )}° · ${Math.round(moon.phaseFraction * 100)}% lit`,
    });
    if (isAbove(moon.alt)) {
      labels.push({
        text: "Moon",
        x: x + 9,
        y: y + 1,
        font: "600 11px 'DM Sans', sans-serif",
        color: withAlpha(sky.moon, 95),
        priority: 99,
        align: "left",
        baseline: "middle",
      });
    }
  }

  // Meteor-shower radiants.
  if (layers.meteors) {
    for (const p of showerPoints) {
      const [x, y] = project(p.alt, p.az);
      ctx.globalAlpha = horizonDim(p.alt, horizonAltDeg);
      drawRadiant(ctx, x, y);
      ctx.globalAlpha = 1;
      hits.push({
        id: p.s.id,
        x,
        y,
        r: 10,
        kind: "shower",
        name: p.s.name,
        detail: showerSummary(p.s.activity),
      });
      if (isAbove(p.alt)) {
        labels.push({
          text: p.s.name,
          x: x + 10,
          y: y - 4,
          font: "10px 'DM Sans', sans-serif",
          color: withAlpha(sky.radiant, 90),
          priority: 58,
          align: "left",
          baseline: "middle",
        });
      }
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
        font: "10px 'DM Sans', sans-serif",
        color: withAlpha(sky.constellation, 72),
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
    ctx.strokeStyle = withAlpha(sky.base, 90);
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
  }: {
    size: number;
    hoverId: string | null;
    selectedId: string | null;
    hits: HitTarget[];
  },
) {
  const sky = skyPalette();

  const drawRing = (id: string): HitTarget | null => {
    const target = hits.find((t) => t.id === id);
    if (!target) return null;
    ctx.strokeStyle = withAlpha(sky.planet, 90);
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

  const title = target.name;
  const sub = target.detail;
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
  ctx.fillStyle = withAlpha(sky.base200, 96);
  ctx.fill();
  ctx.strokeStyle = withAlpha(sky.constellation, 30);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = withAlpha(sky.star, 98);
  ctx.font = "600 11px 'DM Sans', sans-serif";
  ctx.fillText(title, bx + padX, by + padY);
  if (sub) {
    ctx.fillStyle = withAlpha(sky.constellation, 95);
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
  latitude,
  longitude,
  elevationM = 0,
  now,
  layers,
  selectedId,
  onSelect,
  fullscreen = false,
  onToggleFullscreen,
}: SkyMapViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const hitRef = useRef<HitTarget[]>([]);
  const dragRef = useRef<{ x: number; az: number; moved: boolean } | null>(null);

  const [azOffset, setAzOffset] = useState(0);
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<{ id: string | null; at: Date }>({
    id: null,
    at: now,
  });
  const hoverId = hover.at === now ? hover.id : null;

  const frame = useMemo(
    () => createHorizonFrame(now, latitude, longitude, elevationM),
    [now, latitude, longitude, elevationM],
  );

  const points = useMemo(() => {
    return stars.map((s) => ({
      s,
      ...frame.fromJ2000(s.ra, s.dec),
    }));
  }, [stars, frame]);

  const figures = useMemo(() => {
    return constellations.map((c) => {
      const label = frame.fromJ2000(c.label_ra, c.label_dec);
      const strokes = c.strokes.map((stroke) =>
        stroke.map(([ra, dec]) => frame.fromJ2000(ra, dec)),
      );
      return { c, label, strokes };
    });
  }, [constellations, frame]);

  const dsoPoints = useMemo(() => {
    return dso.map((d) => ({
      d,
      ...frame.fromJ2000(d.ra, d.dec),
    }));
  }, [dso, frame]);

  const showerPoints = useMemo(() => {
    return showers.map((s) => ({
      s,
      ...frame.fromJ2000(s.ra, s.dec),
    }));
  }, [showers, frame]);

  const eclipticPoints = useMemo(() => frame.ecliptic(2), [frame]);

  // Keep the canvas square and in sync with its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setSize((prev) => (prev === w ? prev : w));
    };
    // Measure now — don't wait for the observer's first callback.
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
  useEffect(() => {
    const canvas = baseRef.current;
    if (!canvas || size === 0) return;
    const ctx = prepareCanvas(canvas, size);
    if (!ctx) return;
    hitRef.current = drawBaseLayer(ctx, {
      size,
      azOffset,
      layers,
      points,
      figures,
      dsoPoints,
      showerPoints,
      eclipticPoints,
      planets,
      sun,
      moon,
      horizonAltDeg: frame.horizonAltDeg,
    });
  }, [
    points,
    figures,
    dsoPoints,
    planets,
    showerPoints,
    eclipticPoints,
    sun,
    moon,
    layers,
    azOffset,
    size,
    frame,
  ]);

  // ── Overlay layer: hover / tap highlight + tooltip ──────────────
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas || size === 0) return;
    const ctx = prepareCanvas(canvas, size);
    if (!ctx) return;
    drawOverlayLayer(ctx, {
      size,
      hoverId,
      selectedId,
      hits: hitRef.current,
    });
  }, [hoverId, selectedId, size, azOffset, layers, now]);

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

  // Interrupted gestures (OS cancel, lost capture) must not leave a drag active.
  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setHover({ id: null, at: now });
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
          className={`relative aspect-square w-full cursor-grab touch-none border-base-content/10 bg-base-100 active:cursor-grabbing ${
            fullscreen ? "rounded-none border-0" : "rounded-box border"
          }`}
          role="img"
          aria-label={`Sky map for this location: ${points.length} stars, ${dsoPoints.length} deep-sky objects, ${planets.length} planets, ${showerPoints.length} meteor radiants. Below-horizon objects are dimmed. Drag or arrow keys rotate; hover or tap to identify.`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setAzOffset((v) => v + 5);
            }
            if (e.key === "ArrowRight") {
              e.preventDefault();
              setAzOffset((v) => v - 5);
            }
            if (e.key === "Escape") {
              setHover({ id: null, at: now });
              onSelect(null);
            }
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = { x: e.clientX, az: azOffset, moved: false };
            setHover({ id: null, at: now });
          }}
          onPointerMove={(e) => {
            const drag = dragRef.current;
            if (drag) {
              const dx = e.clientX - drag.x;
              if (Math.abs(dx) > 2) drag.moved = true;
              // Drag the sky with the pointer: moving right turns the view left.
              setAzOffset(drag.az - dx * 0.4);
              return;
            }
            const target = pickTarget(e.clientX, e.clientY);
            setHover({ id: target?.id ?? null, at: now });
          }}
          onPointerUp={(e) => {
            const drag = dragRef.current;
            dragRef.current = null;
            // Tap (no drag) identifies the object under the finger.
            if (drag && !drag.moved) {
              const target = pickTarget(e.clientX, e.clientY);
              setHover({ id: target?.id ?? null, at: now });
              onSelect(target?.id ?? null);
            }
          }}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onPointerLeave={() => {
            if (!dragRef.current) setHover({ id: null, at: now });
          }}
        >
          <canvas ref={baseRef} className="absolute inset-0 h-full w-full" />
          <canvas ref={overlayRef} className="absolute inset-0 h-full w-full" />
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
          {dsoPoints.length} deep-sky objects · {planets.length} planets ·{" "}
          {showerPoints.length} meteor radiants · below-horizon objects dimmed
        </p>
      )}
    </div>
  );
}
