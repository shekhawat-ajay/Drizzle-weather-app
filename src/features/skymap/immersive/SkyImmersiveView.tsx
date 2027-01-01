import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MutableRefObject,
  PointerEvent as ReactPointerEvent,
} from "react";
import { Compass, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { createHorizonFrame } from "../skyMath";
import {
  constellationName,
  dsoTypeLabel,
  showerSummary,
  starLabel,
  titleCase,
} from "../display";
import { drawPhaseDisc } from "../phase";
import {
  apparentScreenRadiusPx,
  horizonDim,
} from "../horizon";
import { alpha as withAlpha } from "@/utils/chartPalette";
import { skyPalette } from "../skyPalette";
import SkyFullscreenButton from "../SkyFullscreenButton";
import type {
  SkyConstellation,
  SkyDso,
  SkyLayers,
  SkyShower,
  SkyStar,
} from "../types";
import {
  azAltFromEnu,
  clamp,
  compassPoint,
  deviceDirection,
  enuFromAltAz,
  multiply4,
  normalizeDegrees,
  perspectiveMatrix,
  projectPoint,
  vecCross,
  vecDot,
  vecNormalize,
  viewMatrix,
  type Vec3,
} from "./geometry";
import { layoutLabels, type LabelCandidate } from "./labels";
import { useDeviceOrientation, type DeviceOrientationResult, type DevicePose } from "./useDeviceOrientation";

export interface SkyImmersivePlanet {
  name: string;
  alt: number;
  az: number;
  angularDiameterDeg?: number;
  phaseFraction: number;
  phaseAngle: number;
}

export interface SkyImmersiveMoon {
  alt: number;
  az: number;
  angularDiameterDeg?: number;
  phaseFraction: number;
  phaseAngle: number;
}

export interface SkyImmersiveSun {
  alt: number;
  az: number;
  angularDiameterDeg?: number;
}

interface SkyImmersiveViewProps {
  stars: SkyStar[];
  constellations: SkyConstellation[];
  dso: SkyDso[];
  showers: SkyShower[];
  planets: SkyImmersivePlanet[];
  sun: SkyImmersiveSun | null;
  moon: SkyImmersiveMoon | null;
  latitude: number;
  longitude: number;
  elevationM?: number;
  now: Date;
  layers: SkyLayers;
  selectedId: string | null;
  focus: { id: string; nonce: number } | null;
  onSelect: (id: string | null) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

interface SceneStar {
  id: string;
  name: string;
  mag: number;
  alt: number;
  pos: Vec3;
}

interface SceneDso {
  id: string;
  name: string;
  desig: string;
  type: string;
  mag: number | null;
  alt: number;
  pos: Vec3;
}

interface SceneBody {
  id: string;
  name: string;
  kind: "sun" | "moon" | "planet";
  alt: number;
  az: number;
  pos: Vec3;
  color: readonly [number, number, number, number];
  phaseFraction: number;
  angularDiameterDeg?: number | undefined;
  /** World-space tangent at the body pointing toward the Sun. */
  sunTangent: Vec3;
}

interface SceneShower {
  shower: SkyShower;
  alt: number;
  pos: Vec3;
}

interface SceneLine {
  a: Vec3;
  b: Vec3;
}

interface SceneLabel {
  text: string;
  pos: Vec3;
}

interface Scene {
  horizonAltDeg: number;
  stars: SceneStar[];
  dso: SceneDso[];
  bodies: SceneBody[];
  lines: SceneLine[];
  constellationLabels: SceneLabel[];
  showers: SceneShower[];
  ecliptic: Vec3[];
}

interface HitTarget {
  id: string;
  x: number;
  y: number;
  r: number;
  name: string;
  detail: string;
}

interface ViewPose {
  heading: number;
  pitch: number;
  fov: number;
}

interface GlResources {
  gl: WebGL2RenderingContext;
  pointProgram: WebGLProgram;
  lineProgram: WebGLProgram;
  pointVao: WebGLVertexArrayObject;
  lineVao: WebGLVertexArrayObject;
  pointPos: WebGLBuffer;
  pointSize: WebGLBuffer;
  pointColor: WebGLBuffer;
  linePos: WebGLBuffer;
  uPointVP: WebGLUniformLocation | null;
  uPointScale: WebGLUniformLocation | null;
  uPointHorizonAlt: WebGLUniformLocation | null;
  uLineVP: WebGLUniformLocation | null;
  uLineColor: WebGLUniformLocation | null;
  uLineHorizonAlt: WebGLUniformLocation | null;
  pointCount: number;
  lineVertexCount: number;
}

const DEFAULT_POSE: ViewPose = { heading: 180, pitch: 28, fov: 70 };
const MIN_FOV = 18;
const MAX_FOV = 100;
const DSO_LINE_COLOR: readonly [number, number, number, number] = [
  0.72, 0.6, 0.98, 0.9,
];

const POINT_VERTEX = `#version 300 es
in vec3 aPos;
in float aSize;
in vec4 aColor;
uniform mat4 uVP;
uniform float uPointScale;
out vec4 vColor;
out float vAlt;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
  gl_PointSize = aSize * uPointScale;
  vColor = aColor;
  vAlt = aPos.z;
}`;

const POINT_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 vColor;
in float vAlt;
uniform float uHorizonAlt;
out vec4 outColor;
void main() {
  // Below-horizon objects stay visible but dim with depth.
  float altDeg = degrees(asin(clamp(vAlt, -1.0, 1.0)));
  float depth = altDeg - uHorizonAlt;
  float dim = depth >= 0.0 ? 1.0 : max(0.12, 0.45 + depth / 90.0 * 0.33);
  vec2 d = gl_PointCoord - vec2(0.5);
  if (dot(d, d) > 0.25) discard;
  outColor = vec4(vColor.rgb * vColor.a * dim, vColor.a * dim);
}`;

const LINE_VERTEX = `#version 300 es
in vec3 aPos;
uniform mat4 uVP;
out float vAlt;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
  vAlt = aPos.z;
}`;

const LINE_FRAGMENT = `#version 300 es
precision mediump float;
in float vAlt;
uniform vec4 uColor;
uniform float uHorizonAlt;
out vec4 outColor;
void main() {
  float altDeg = degrees(asin(clamp(vAlt, -1.0, 1.0)));
  float depth = altDeg - uHorizonAlt;
  float dim = depth >= 0.0 ? 1.0 : max(0.12, 0.45 + depth / 90.0 * 0.33);
  outColor = vec4(uColor.rgb * uColor.a * dim, uColor.a * dim);
}`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Sky shader failed:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("Sky program failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function starSize(mag: number): number {
  if (mag <= 0.5) return 5;
  if (mag <= 1.5) return 4;
  if (mag <= 2.5) return 3.2;
  if (mag <= 3.5) return 2.4;
  if (mag <= 4.5) return 1.9;
  return 1.4;
}

function starColor(mag: number): readonly [number, number, number, number] {
  if (mag <= 2) return [1, 0.93, 0.68, 0.98];
  if (mag <= 4) return [1, 0.9, 0.65, 0.82];
  return [0.85, 0.88, 0.95, 0.6];
}

function roundRectPath(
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

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  align: "left" | "center" | "right",
) {
  const sky = skyPalette();
  ctx.font = "600 11px 'JetBrains Mono', monospace";
  const width = ctx.measureText(text).width + 16;
  const height = 20;
  const left =
    align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  const top = y - height / 2;
  roundRectPath(ctx, left, top, width, height, 10);
  ctx.fillStyle = withAlpha(sky.base, 62);
  ctx.fill();
  ctx.strokeStyle = withAlpha(sky.constellation, 25);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = withAlpha(sky.moon, 90);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + width / 2, top + height / 2 + 0.5);
}

/** Small "radiating" marker for a meteor-shower radiant. */
function drawRadiantMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  const sky = skyPalette();
  ctx.strokeStyle = withAlpha(sky.radiant, 90);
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

/** Tangent at `pos` pointing toward the Sun, for phase-disc orientation. */
function sunTangentAt(pos: Vec3, sunPos: Vec3 | null): Vec3 {
  if (!sunPos) return [1, 0, 0];
  const projection = vecDot(sunPos, pos);
  return vecNormalize([
    sunPos[0] - pos[0] * projection,
    sunPos[1] - pos[1] * projection,
    sunPos[2] - pos[2] * projection,
  ]);
}

function drawTooltip(
  ctx: CanvasRenderingContext2D,
  hit: HitTarget,
  width: number,
  height: number,
) {
  const sky = skyPalette();
  ctx.font = "600 11px 'DM Sans', sans-serif";
  const titleWidth = ctx.measureText(hit.name).width;
  ctx.font = "9px 'JetBrains Mono', monospace";
  const detailWidth = ctx.measureText(hit.detail).width;

  const padX = 8;
  const padY = 6;
  const gap = 4;
  const boxWidth = Math.max(titleWidth, detailWidth) + padX * 2;
  const boxHeight = 11 + gap + 9 + padY * 2;

  let left = hit.x + 14;
  let top = hit.y - boxHeight - 12;
  if (left + boxWidth > width - 6) left = hit.x - boxWidth - 14;
  if (top < 6) top = hit.y + 14;
  left = clamp(left, 6, Math.max(6, width - boxWidth - 6));
  top = clamp(top, 6, Math.max(6, height - boxHeight - 6));

  roundRectPath(ctx, left, top, boxWidth, boxHeight, 8);
  ctx.fillStyle = withAlpha(sky.base200, 96);
  ctx.fill();
  ctx.strokeStyle = withAlpha(sky.constellation, 30);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = withAlpha(sky.star, 98);
  ctx.font = "600 11px 'DM Sans', sans-serif";
  ctx.fillText(hit.name, left + padX, top + padY);
  ctx.fillStyle = withAlpha(sky.constellation, 95);
  ctx.font = "9px 'JetBrains Mono', monospace";
  ctx.fillText(hit.detail, left + padX, top + padY + 11 + gap);
}

/** Find a catalog object's ENU position in the current scene. */
function scenePosition(scene: Scene, id: string): Vec3 | null {
  for (const star of scene.stars) {
    if (star.id === id) return star.pos;
  }
  for (const object of scene.dso) {
    if (object.id === id) return object.pos;
  }
  for (const body of scene.bodies) {
    if (body.id === id) return body.pos;
  }
  for (const radiant of scene.showers) {
    if (radiant.shower.id === id) return radiant.pos;
  }
  return null;
}

function buildScene({
  stars,
  dso,
  constellations,
  showers,
  planets,
  sun,
  moon,
  now,
  latitude,
  longitude,
  elevationM = 0,
}: {
  stars: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  showers: SkyShower[];
  planets: SkyImmersivePlanet[];
  sun: SkyImmersiveSun | null;
  moon: SkyImmersiveMoon | null;
  now: Date;
  latitude: number;
  longitude: number;
  elevationM?: number;
}): Scene {
    const frame = createHorizonFrame(now, latitude, longitude, elevationM);

    const sceneStars: SceneStar[] = [];
    for (const star of stars) {
      const { alt, az } = frame.fromJ2000(star.ra, star.dec);
      sceneStars.push({
        id: star.id,
        name: star.name,
        mag: star.mag,
        alt,
        pos: enuFromAltAz(alt, az),
      });
    }

    const sceneDso: SceneDso[] = [];
    for (const object of dso) {
      const { alt, az } = frame.fromJ2000(object.ra, object.dec);
      sceneDso.push({
        id: object.id,
        name: object.name ? titleCase(object.name) : object.desig,
        desig: object.desig,
        type: object.type,
        mag: object.mag,
        alt,
        pos: enuFromAltAz(alt, az),
      });
    }

    const lines: SceneLine[] = [];
    const constellationLabels: SceneLabel[] = [];
    for (const figure of constellations) {
      for (const stroke of figure.strokes) {
        for (let i = 0; i < stroke.length - 1; i++) {
          const first = stroke[i];
          const second = stroke[i + 1];
          if (!first || !second) continue;
          const a = frame.fromJ2000(first[0], first[1]);
          const b = frame.fromJ2000(second[0], second[1]);
          lines.push({
            a: enuFromAltAz(a.alt, a.az),
            b: enuFromAltAz(b.alt, b.az),
          });
        }
      }

      const label = frame.fromJ2000(figure.label_ra, figure.label_dec);
      if (label.alt - frame.horizonAltDeg > 10) {
        constellationLabels.push({
          text: constellationName(figure.id, figure.name),
          pos: enuFromAltAz(label.alt, label.az),
        });
      }
    }

    const bodies: SceneBody[] = [];
    const sunPos = sun ? enuFromAltAz(sun.alt, sun.az) : null;
    for (const planet of planets) {
      const pos = enuFromAltAz(planet.alt, planet.az);
      bodies.push({
        id: `planet/${planet.name.toLowerCase()}`,
        name: planet.name,
        kind: "planet",
        alt: planet.alt,
        az: planet.az,
        pos,
        color: [1, 0.72, 0.35, 1],
        phaseFraction: planet.phaseFraction,
        angularDiameterDeg: planet.angularDiameterDeg,
        sunTangent: sunTangentAt(pos, sunPos),
      });
    }
    if (sun) {
      bodies.push({
        id: "planet/sun",
        name: "Sun",
        kind: "sun",
        alt: sun.alt,
        az: sun.az,
        pos: enuFromAltAz(sun.alt, sun.az),
        color: [1, 0.82, 0.3, 1],
        phaseFraction: 1,
        angularDiameterDeg: sun.angularDiameterDeg,
        sunTangent: [0, 0, 0],
      });
    }
    if (moon) {
      const pos = enuFromAltAz(moon.alt, moon.az);
      bodies.push({
        id: "planet/moon",
        name: "Moon",
        kind: "moon",
        alt: moon.alt,
        az: moon.az,
        pos,
        color: [0.92, 0.94, 0.98, 1],
        phaseFraction: moon.phaseFraction,
        angularDiameterDeg: moon.angularDiameterDeg,
        sunTangent: sunTangentAt(pos, sunPos),
      });
    }

    const sceneShowers: SceneShower[] = [];
    for (const shower of showers) {
      const { alt, az } = frame.fromJ2000(shower.ra, shower.dec);
      sceneShowers.push({
        shower,
        alt,
        pos: enuFromAltAz(alt, az),
      });
    }

    const ecliptic: Vec3[] = frame
      .ecliptic(2)
      .map(({ alt, az }) => enuFromAltAz(alt, az));

    return {
      horizonAltDeg: frame.horizonAltDeg,
      stars: sceneStars,
      dso: sceneDso,
      bodies,
      lines,
      constellationLabels,
      showers: sceneShowers,
      ecliptic,
    };
}

function renderImmersiveFrame({
  wrap,
  sky,
  overlay,
  viewRef,
  poseRef,
  sensorActiveRef,
  glRef,
  sceneRef,
  layers,
  hitsRef,
  arrowRef,
  selectedRef,
  withOverlay,
}: {
  wrap: HTMLDivElement | null;
  sky: HTMLCanvasElement | null;
  overlay: HTMLCanvasElement | null;
  viewRef: MutableRefObject<ViewPose>;
  poseRef: MutableRefObject<DevicePose | null>;
  sensorActiveRef: MutableRefObject<boolean>;
  glRef: MutableRefObject<GlResources | null>;
  sceneRef: MutableRefObject<Scene>;
  layers: SkyLayers;
  hitsRef: MutableRefObject<HitTarget[]>;
  arrowRef: MutableRefObject<{ id: string; x: number; y: number } | null>;
  selectedRef: MutableRefObject<string | null>;
  withOverlay: boolean;
}): void {
      if (!wrap || !sky || !overlay) return;

      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      if (width === 0 || height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (sky.width !== pixelWidth) sky.width = pixelWidth;
      if (sky.height !== pixelHeight) sky.height = pixelHeight;
      if (overlay.width !== pixelWidth) overlay.width = pixelWidth;
      if (overlay.height !== pixelHeight) overlay.height = pixelHeight;

      const view = viewRef.current;
      const pose = poseRef.current;
      if (sensorActiveRef.current && pose) {
        const direction = deviceDirection(
          pose.alpha,
          pose.beta,
          pose.gamma,
          pose.screenAngle,
        );
        const { alt, az } = azAltFromEnu(direction);
        view.heading = az;
        view.pitch = alt;
      }

      const direction = enuFromAltAz(view.pitch, view.heading);
      const viewMatrixValue = viewMatrix(direction, [0, 0, 1]);
      const projection = perspectiveMatrix(
        view.fov,
        width / height,
        0.05,
        10,
      );
      const mvp = multiply4(projection, viewMatrixValue);
      // Camera basis for screen-space orientation of phase discs. Fall back
      // when looking straight up, where the cross product degenerates.
      const rightRaw = vecCross(direction, [0, 0, 1]);
      const cameraRight =
        Math.hypot(rightRaw[0], rightRaw[1], rightRaw[2]) < 1e-4
          ? ([1, 0, 0] as Vec3)
          : vecNormalize(rightRaw);
      const cameraUp = vecCross(cameraRight, direction);

      const horizonAltDeg = sceneRef.current.horizonAltDeg;
      const resources = glRef.current;
      if (resources) {
        const { gl } = resources;
        gl.viewport(0, 0, pixelWidth, pixelHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(resources.pointProgram);
        gl.bindVertexArray(resources.pointVao);
        gl.uniformMatrix4fv(resources.uPointVP, false, mvp);
        gl.uniform1f(resources.uPointScale, dpr);
        gl.uniform1f(resources.uPointHorizonAlt, horizonAltDeg);
        gl.drawArrays(gl.POINTS, 0, resources.pointCount);

        if (resources.lineVertexCount > 0) {
          gl.useProgram(resources.lineProgram);
          gl.bindVertexArray(resources.lineVao);
          gl.uniformMatrix4fv(resources.uLineVP, false, mvp);
          gl.uniform4f(resources.uLineColor, 0.58, 0.64, 0.75, 0.35);
          gl.uniform1f(resources.uLineHorizonAlt, horizonAltDeg);
          gl.drawArrays(gl.LINES, 0, resources.lineVertexCount);
        }
        gl.bindVertexArray(null);
      }

      if (!withOverlay) return;

      const ctx = overlay.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const pal = skyPalette();

      // Horizon and altitude rings.
      const strokeCircle = (
        alt: number,
        stroke: string,
        dash: number[] | null,
      ) => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.setLineDash(dash ?? []);
        let previous: { x: number; y: number } | null = null;
        for (let az = 0; az <= 360; az += 3) {
          const point = projectPoint(
            mvp,
            enuFromAltAz(alt, az),
            width,
            height,
          );
          if (point.visible) {
            if (previous) {
              ctx.beginPath();
              ctx.moveTo(previous.x, previous.y);
              ctx.lineTo(point.x, point.y);
              ctx.stroke();
            }
            previous = { x: point.x, y: point.y };
          } else {
            previous = null;
          }
        }
        ctx.setLineDash([]);
      };

      if (layers.horizon) {
        strokeCircle(horizonAltDeg, withAlpha(pal.planet, 32), null);

        // Cardinal marks on the horizon.
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = withAlpha(pal.planet, 72);
        for (const [label, az] of [
          ["N", 0],
          ["E", 90],
          ["S", 180],
          ["W", 270],
        ] as const) {
          const point = projectPoint(
            mvp,
            enuFromAltAz(horizonAltDeg, az),
            width,
            height,
          );
          if (point.visible) ctx.fillText(label, point.x, point.y - 5);
        }
      }

      if (layers.grid) {
        strokeCircle(30, withAlpha(pal.constellation, 12), [2, 6]);
        strokeCircle(60, withAlpha(pal.constellation, 12), [2, 6]);
        strokeCircle(-30, withAlpha(pal.constellation, 6), [2, 6]);
        strokeCircle(-60, withAlpha(pal.constellation, 6), [2, 6]);

        // Azimuth great circles through the zenith every 45°.
        ctx.strokeStyle = withAlpha(pal.constellation, 9);
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 6]);
        for (let az = 0; az < 360; az += 45) {
          let previous: { x: number; y: number } | null = null;
          for (let alt = horizonAltDeg; alt <= 90; alt += 3) {
            const point = projectPoint(
              mvp,
              enuFromAltAz(alt, az),
              width,
              height,
            );
            if (point.visible) {
              if (previous) {
                ctx.beginPath();
                ctx.moveTo(previous.x, previous.y);
                ctx.lineTo(point.x, point.y);
                ctx.stroke();
              }
              previous = { x: point.x, y: point.y };
            } else {
              previous = null;
            }
          }
        }

        // Continue the spokes below the horizon at a fainter weight.
        ctx.strokeStyle = withAlpha(pal.constellation, 4.5);
        for (let az = 0; az < 360; az += 45) {
          let previous: { x: number; y: number } | null = null;
          for (let alt = horizonAltDeg; alt >= -90; alt -= 3) {
            const point = projectPoint(
              mvp,
              enuFromAltAz(alt, az),
              width,
              height,
            );
            if (point.visible) {
              if (previous) {
                ctx.beginPath();
                ctx.moveTo(previous.x, previous.y);
                ctx.lineTo(point.x, point.y);
                ctx.stroke();
              }
              previous = { x: point.x, y: point.y };
            } else {
              previous = null;
            }
          }
        }
        ctx.setLineDash([]);
      }

      const sceneNow = sceneRef.current;

      if (layers.ecliptic) {
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        const horizonSin = Math.sin((horizonAltDeg * Math.PI) / 180);
        let previous: { x: number; y: number; up: boolean } | null = null;
        for (const position of sceneNow.ecliptic) {
          const point = projectPoint(mvp, position, width, height);
          if (!point.visible) {
            previous = null;
            continue;
          }
          const up = position[2] >= horizonSin;
          if (previous) {
            ctx.strokeStyle = withAlpha(
              pal.ecliptic,
              !previous.up && !up ? 12 : 32,
            );
            ctx.beginPath();
            ctx.moveTo(previous.x, previous.y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
          }
          previous = { x: point.x, y: point.y, up };
        }
        ctx.setLineDash([]);
      }

      const hits: HitTarget[] = [];
      const candidates: LabelCandidate[] = [];

      if (layers.stars) {
        for (const star of sceneNow.stars) {
          if (star.alt <= horizonAltDeg) continue;
          const point = projectPoint(mvp, star.pos, width, height);
          if (!point.visible) continue;
          const radius = star.mag <= 2 ? 7 : 6;
          hits.push({
            id: star.id,
            x: point.x,
            y: point.y,
            r: radius,
            name: starLabel(star.name, star.id),
            detail: `Star · mag ${star.mag.toFixed(1)}`,
          });
          if (star.mag <= 2.3 && star.name) {
            candidates.push({
              text: star.name,
              x: point.x + 7,
              y: point.y - 5,
              font: "10px 'DM Sans', sans-serif",
              color: withAlpha(pal.star, 92),
              priority: 78 - star.mag * 8,
              align: "left",
              baseline: "middle",
            });
          }
        }
      }

      if (layers.dso) {
        for (const object of sceneNow.dso) {
          if (object.alt <= horizonAltDeg) continue;
          const point = projectPoint(mvp, object.pos, width, height);
          if (!point.visible) continue;
          hits.push({
            id: object.id,
            x: point.x,
            y: point.y,
            r: 8,
            name: object.name,
            detail: `${dsoTypeLabel(object.type)}${
              object.mag != null ? ` · mag ${object.mag.toFixed(1)}` : ""
            }`,
          });
          const isMessier = /^M\d+/.test(object.desig);
          if (isMessier || (object.mag != null && object.mag <= 5)) {
            candidates.push({
              text: object.desig,
              x: point.x + 7,
              y: point.y + 4,
              font: "9px 'JetBrains Mono', monospace",
              color: withAlpha(pal.dso, 85),
              priority: isMessier ? 46 : 40,
              align: "left",
              baseline: "middle",
            });
          }
        }
      }

      if (layers.solarSystem) {
        for (const body of sceneNow.bodies) {
          const point = projectPoint(mvp, body.pos, width, height);
          if (!point.visible) continue;
          const below = body.alt < horizonAltDeg;
          if (below) {
            ctx.globalAlpha = horizonDim(body.alt, horizonAltDeg);
          }

          const floorRadius =
            body.kind === "sun" ? 5.5 : body.kind === "moon" ? 4.5 : 3;
          const radius = apparentScreenRadiusPx(
            body.angularDiameterDeg,
            floorRadius,
            view.fov,
            height,
          );

          if (body.kind === "sun") {
            ctx.fillStyle = withAlpha(pal.planet, 95);
            ctx.beginPath();
            ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const dx = vecDot(body.sunTangent, cameraRight);
            const dy = -vecDot(body.sunTangent, cameraUp);
            const angle =
              Math.hypot(dx, dy) < 1e-4 ? -Math.PI / 2 : Math.atan2(dy, dx);
            drawPhaseDisc(
              ctx,
              point.x,
              point.y,
              radius,
              body.phaseFraction,
              angle,
              body.kind === "moon"
                ? {
                    dark: withAlpha(pal.base300, 95),
                    light: withAlpha(pal.moon, 98),
                    outline: withAlpha(pal.constellation, 35),
                  }
                : {
                    dark: withAlpha(pal.base300, 92),
                    light: pal.planet,
                  },
            );
          }

          if (!below) {
            hits.push({
              id: body.id,
              x: point.x,
              y: point.y,
              r: 12,
              name: body.name,
              detail: `${body.kind === "planet" ? "Planet" : body.kind === "sun" ? "Sun" : "Moon"} · alt ${Math.round(
                body.alt,
              )}° · az ${Math.round(body.az)}°${
                body.kind === "sun"
                  ? ""
                  : ` · ${Math.round(body.phaseFraction * 100)}% lit`
              }`,
            });
            candidates.push({
              text: body.name,
              x: point.x + 12,
              y: point.y + 1,
              font: "600 11px 'DM Sans', sans-serif",
              color: withAlpha(pal.planet, 96),
              priority: body.kind === "planet" ? 96 : 100,
              align: "left",
              baseline: "middle",
            });
          }
          ctx.globalAlpha = 1;
        }
      }

      if (layers.meteors) {
        for (const radiant of sceneNow.showers) {
          const point = projectPoint(mvp, radiant.pos, width, height);
          if (!point.visible) continue;
          const below = radiant.alt < horizonAltDeg;
          if (below) {
            ctx.globalAlpha = horizonDim(radiant.alt, horizonAltDeg);
          }
          drawRadiantMarker(ctx, point.x, point.y);
          if (!below) {
            hits.push({
              id: radiant.shower.id,
              x: point.x,
              y: point.y,
              r: 12,
              name: radiant.shower.name,
              detail: showerSummary(radiant.shower.activity),
            });
            candidates.push({
              text: radiant.shower.name,
              x: point.x + 11,
              y: point.y - 4,
              font: "10px 'DM Sans', sans-serif",
              color: withAlpha(pal.radiant, 90),
              priority: 60,
              align: "left",
              baseline: "middle",
            });
          }
          ctx.globalAlpha = 1;
        }
      }

      if (layers.constellations) {
        for (const label of sceneNow.constellationLabels) {
          const point = projectPoint(mvp, label.pos, width, height);
          if (!point.visible) continue;
          candidates.push({
            text: label.text,
            x: point.x,
            y: point.y - 8,
            font: "10px 'DM Sans', sans-serif",
            color: withAlpha(pal.constellation, 72),
            priority: 32,
            align: "center",
            baseline: "bottom",
          });
        }
      }

      const placed = layoutLabels(candidates, {
        width,
        height,
        measure: (text, font) => {
          ctx.font = font;
          return ctx.measureText(text).width;
        },
      });

      for (const label of placed) {
        ctx.font = label.font;
        ctx.textAlign = label.align;
        ctx.textBaseline = label.baseline;
        ctx.lineJoin = "round";
        ctx.lineWidth = 3;
        ctx.strokeStyle = withAlpha(pal.base, 88);
        ctx.strokeText(label.text, label.x, label.y);
        ctx.fillStyle = label.color;
        ctx.fillText(label.text, label.x, label.y);
      }

      hitsRef.current = hits;
      arrowRef.current = null;

      // Selection ring and tooltip.
      const activeSelection = selectedRef.current;
      if (activeSelection) {
        const selected = hits.find((hit) => hit.id === activeSelection);
        if (selected) {
          ctx.strokeStyle = withAlpha(pal.planet, 90);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(
            selected.x,
            selected.y,
            Math.max(selected.r + 2, 9),
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          drawTooltip(ctx, selected, width, height);
        } else {
          // The selected object is outside the current view. Point to it at
          // the screen edge; tapping the arrow swings the camera onto it.
          const target = scenePosition(sceneNow, activeSelection);
          if (target) {
            const right = vecNormalize(vecCross(direction, [0, 0, 1]));
            const up = vecCross(right, direction);
            let dx = vecDot(target, right);
            let dy = -vecDot(target, up);
            const magnitude = Math.hypot(dx, dy);
            if (magnitude > 1e-4) {
              dx /= magnitude;
              dy /= magnitude;
            } else {
              dx = 0;
              dy = -1;
            }

            const margin = 34;
            const halfWidth = Math.max(width / 2 - margin, 1);
            const halfHeight = Math.max(height / 2 - margin, 1);
            const scaleX =
              Math.abs(dx) > 1e-4 ? halfWidth / Math.abs(dx) : Infinity;
            const scaleY =
              Math.abs(dy) > 1e-4 ? halfHeight / Math.abs(dy) : Infinity;
            const scale = Math.min(scaleX, scaleY);
            const ax = width / 2 + dx * scale;
            const ay = height / 2 + dy * scale;
            arrowRef.current = { id: activeSelection, x: ax, y: ay };

            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(Math.atan2(dy, dx));
            ctx.beginPath();
            ctx.moveTo(13, 0);
            ctx.lineTo(-6, 8);
            ctx.lineTo(-6, -8);
            ctx.closePath();
            ctx.fillStyle = withAlpha(pal.planet, 95);
            ctx.fill();
            ctx.strokeStyle = withAlpha(pal.base, 85);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Crosshair and HUD.
      ctx.strokeStyle = withAlpha(pal.planet, 50);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width / 2 - 12, height / 2);
      ctx.lineTo(width / 2 - 8, height / 2);
      ctx.moveTo(width / 2 + 8, height / 2);
      ctx.lineTo(width / 2 + 12, height / 2);
      ctx.moveTo(width / 2, height / 2 - 12);
      ctx.lineTo(width / 2, height / 2 - 8);
      ctx.moveTo(width / 2, height / 2 + 8);
      ctx.lineTo(width / 2, height / 2 + 12);
      ctx.stroke();

      const headingLabel = `${compassPoint(view.heading)} ${Math.round(
        normalizeDegrees(view.heading),
      )
        .toString()
        .padStart(3, "0")}°`;
      drawPill(ctx, width / 2, 20, headingLabel, "center");
      drawPill(
        ctx,
        width - 12,
        20,
        `${Math.round(view.fov)}° FOV`,
        "right",
      );
}

function createGlResources(gl: WebGL2RenderingContext): GlResources | null {
  const pointProgram = createProgram(gl, POINT_VERTEX, POINT_FRAGMENT);
  const lineProgram = createProgram(gl, LINE_VERTEX, LINE_FRAGMENT);
  if (!pointProgram || !lineProgram) return null;

  const pointVao = gl.createVertexArray();
  const lineVao = gl.createVertexArray();
  const pointPos = gl.createBuffer();
  const pointSize = gl.createBuffer();
  const pointColor = gl.createBuffer();
  const linePos = gl.createBuffer();
  if (
    !pointVao ||
    !lineVao ||
    !pointPos ||
    !pointSize ||
    !pointColor ||
    !linePos
  ) {
    return null;
  }

  gl.bindVertexArray(pointVao);
  const posLoc = gl.getAttribLocation(pointProgram, "aPos");
  gl.bindBuffer(gl.ARRAY_BUFFER, pointPos);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

  const sizeLoc = gl.getAttribLocation(pointProgram, "aSize");
  gl.bindBuffer(gl.ARRAY_BUFFER, pointSize);
  gl.enableVertexAttribArray(sizeLoc);
  gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, 0, 0);

  const colorLoc = gl.getAttribLocation(pointProgram, "aColor");
  gl.bindBuffer(gl.ARRAY_BUFFER, pointColor);
  gl.enableVertexAttribArray(colorLoc);
  gl.vertexAttribPointer(colorLoc, 4, gl.FLOAT, false, 0, 0);

  gl.bindVertexArray(lineVao);
  const lineLoc = gl.getAttribLocation(lineProgram, "aPos");
  gl.bindBuffer(gl.ARRAY_BUFFER, linePos);
  gl.enableVertexAttribArray(lineLoc);
  gl.vertexAttribPointer(lineLoc, 3, gl.FLOAT, false, 0, 0);

  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  return {
    gl,
    pointProgram,
    lineProgram,
    pointVao,
    lineVao,
    pointPos,
    pointSize,
    pointColor,
    linePos,
    uPointVP: gl.getUniformLocation(pointProgram, "uVP"),
    uPointScale: gl.getUniformLocation(pointProgram, "uPointScale"),
    uPointHorizonAlt: gl.getUniformLocation(pointProgram, "uHorizonAlt"),
    uLineVP: gl.getUniformLocation(lineProgram, "uVP"),
    uLineColor: gl.getUniformLocation(lineProgram, "uColor"),
    uLineHorizonAlt: gl.getUniformLocation(lineProgram, "uHorizonAlt"),
    pointCount: 0,
    lineVertexCount: 0,
  };
}

function disposeGlResources(resources: GlResources) {
  const { gl } = resources;
  gl.deleteBuffer(resources.pointPos);
  gl.deleteBuffer(resources.pointSize);
  gl.deleteBuffer(resources.pointColor);
  gl.deleteBuffer(resources.linePos);
  gl.deleteVertexArray(resources.pointVao);
  gl.deleteVertexArray(resources.lineVao);
  gl.deleteProgram(resources.pointProgram);
  gl.deleteProgram(resources.lineProgram);
}

function uploadScene(
  resources: GlResources,
  scene: Scene,
  layers: SkyLayers,
) {
  const { gl } = resources;

  const visibleStars = layers.stars ? scene.stars : [];
  const visibleDso = layers.dso ? scene.dso : [];
  const visibleBodies = layers.solarSystem ? scene.bodies : [];
  const visibleLines = layers.constellations ? scene.lines : [];

  const total =
    visibleStars.length + visibleDso.length + visibleBodies.length;
  const positions = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const colors = new Float32Array(total * 4);

  let index = 0;
  const pushPoint = (
    pos: Vec3,
    size: number,
    color: readonly [number, number, number, number],
  ) => {
    positions[index * 3] = pos[0];
    positions[index * 3 + 1] = pos[1];
    positions[index * 3 + 2] = pos[2];
    sizes[index] = size;
    colors[index * 4] = color[0];
    colors[index * 4 + 1] = color[1];
    colors[index * 4 + 2] = color[2];
    colors[index * 4 + 3] = color[3];
    index += 1;
  };

  for (const star of visibleStars) {
    pushPoint(star.pos, starSize(star.mag), starColor(star.mag));
  }
  for (const object of visibleDso) {
    pushPoint(object.pos, 3.2, DSO_LINE_COLOR);
  }
  for (const body of visibleBodies) {
    const size =
      body.kind === "sun" ? 16 : body.kind === "moon" ? 11 : 7;
    pushPoint(body.pos, size, body.color);
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, resources.pointPos);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, resources.pointSize);
  gl.bufferData(gl.ARRAY_BUFFER, sizes, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, resources.pointColor);
  gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW);
  resources.pointCount = total;

  const linePositions = new Float32Array(visibleLines.length * 6);
  let cursor = 0;
  for (const line of visibleLines) {
    linePositions[cursor] = line.a[0];
    linePositions[cursor + 1] = line.a[1];
    linePositions[cursor + 2] = line.a[2];
    linePositions[cursor + 3] = line.b[0];
    linePositions[cursor + 4] = line.b[1];
    linePositions[cursor + 5] = line.b[2];
    cursor += 6;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, resources.linePos);
  gl.bufferData(gl.ARRAY_BUFFER, linePositions, gl.DYNAMIC_DRAW);
  resources.lineVertexCount = visibleLines.length * 2;
}

function getSensorStatusText(orientation: DeviceOrientationResult): string {
  switch (orientation.status) {
    case "unsupported":
      return "No compass";
    case "insecure":
      return "Compass needs HTTPS";
    case "denied":
      return "Compass blocked";
    case "requesting":
      return "Compass…";
    case "active":
      if (!orientation.hasData) return "Compass…";
      return orientation.absolute ? "Compass · true N" : "Compass · relative";
    default:
      return "Drag to look";
  }
}

function ImmersiveHud({
  statusText,
  webglError,
  orientation,
  zoom,
  reset,
  fullscreen,
  onToggleFullscreen,
}: {
  statusText: string;
  webglError: boolean;
  orientation: DeviceOrientationResult;
  zoom: (factor: number) => void;
  reset: () => void;
  fullscreen: boolean;
  onToggleFullscreen?: (() => void) | undefined;
}) {
  const compassOn = orientation.active;

  return (
    <>
      <div className="pointer-events-none absolute top-12 left-3 flex max-w-[60%] flex-col gap-1">
        <span className="w-fit rounded-full bg-base-100/65 px-2.5 py-1 text-xs font-medium tracking-wide text-base-content/90 backdrop-blur">
          {statusText}
        </span>
        {webglError && (
          <span className="w-fit rounded-full bg-warning/15 px-2.5 py-1 text-xs font-medium text-warning backdrop-blur">
            WebGL2 unavailable: labels only
          </span>
        )}
      </div>

      <div
        className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-2 p-3 pr-14"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-pressed={compassOn}
          onClick={() => {
            if (orientation.active) orientation.stop();
            else void orientation.start();
          }}
          disabled={
            orientation.status === "unsupported" ||
            orientation.status === "insecure" ||
            orientation.status === "requesting"
          }
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur transition-colors disabled:opacity-40 ${
            compassOn
              ? "border-accent/60 bg-accent/10 text-accent"
              : "border-base-content/20 bg-base-200/80 text-base-content hover:bg-base-300"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          {orientation.status === "requesting"
            ? "Requesting…"
            : orientation.status === "insecure"
              ? "HTTPS required"
              : compassOn
                ? "Compass on"
                : "Use compass"}
        </button>

        <button
          type="button"
          onClick={() => zoom(1.2)}
          aria-label="Zoom out"
          className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-base-content/20 bg-base-200/80 text-base-content backdrop-blur transition-colors hover:bg-base-300"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoom(0.8)}
          aria-label="Zoom in"
          className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-base-content/20 bg-base-200/80 text-base-content backdrop-blur transition-colors hover:bg-base-300"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={reset}
          aria-label="Reset view"
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-base-content/20 bg-base-200/80 px-3 py-1.5 text-xs font-medium text-base-content backdrop-blur transition-colors hover:bg-base-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {onToggleFullscreen && (
        <SkyFullscreenButton active={fullscreen} onToggle={onToggleFullscreen} />
      )}
    </>
  );
}

function useImmersiveGestures({
  wrapRef,
  viewRef,
  pointersRef,
  dragRef,
  pinchRef,
  arrowRef,
  hitsRef,
  selectedRef,
  sensorActiveRef,
  focusOn,
  stopOrientation,
  onSelect,
  zoom,
}: {
  wrapRef: MutableRefObject<HTMLDivElement | null>;
  viewRef: MutableRefObject<ViewPose>;
  pointersRef: MutableRefObject<Map<number, { x: number; y: number }>>;
  dragRef: MutableRefObject<{
    x: number;
    y: number;
    heading: number;
    pitch: number;
    moved: boolean;
  } | null>;
  pinchRef: MutableRefObject<{ distance: number; fov: number } | null>;
  arrowRef: MutableRefObject<{ id: string; x: number; y: number } | null>;
  hitsRef: MutableRefObject<HitTarget[]>;
  selectedRef: MutableRefObject<string | null>;
  sensorActiveRef: MutableRefObject<boolean>;
  focusOn: (id: string) => void;
  stopOrientation: () => void;
  onSelect: (id: string | null) => void;
  zoom: (factor: number) => void;
}) {
  const reset = useCallback(() => {
    stopOrientation();
    viewRef.current = { ...DEFAULT_POSE };
    selectedRef.current = null;
    onSelect(null);
  }, [stopOrientation, onSelect, selectedRef, viewRef]);

  const pickHit = (clientX: number, clientY: number): HitTarget | null => {
    const wrap = wrapRef.current;
    if (!wrap) return null;
    const rect = wrap.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: HitTarget | null = null;
    let bestDistance = Infinity;
    for (const hit of hitsRef.current) {
      const distance = Math.hypot(x - hit.x, y - hit.y);
      if (distance <= hit.r + 4 && distance < bestDistance) {
        bestDistance = distance;
        best = hit;
      }
    }
    return best;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        heading: viewRef.current.heading,
        pitch: viewRef.current.pitch,
        moved: false,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      dragRef.current = null;
      const [first, second] = [...pointersRef.current.values()];
      if (first && second) {
        pinchRef.current = {
          distance: Math.hypot(first.x - second.x, first.y - second.y),
          fov: viewRef.current.fov,
        };
      }
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const [first, second] = [...pointersRef.current.values()];
      if (first && second) {
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const ratio = pinchRef.current.distance / Math.max(distance, 1);
        viewRef.current.fov = clamp(
          pinchRef.current.fov * ratio,
          MIN_FOV,
          MAX_FOV,
        );
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || sensorActiveRef.current) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    const scale = viewRef.current.fov / Math.max(wrapRef.current?.clientHeight ?? 1, 1);
    viewRef.current.heading = normalizeDegrees(drag.heading - dx * scale);
    viewRef.current.pitch = clamp(drag.pitch + dy * scale, -88, 88);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = pointersRef.current.get(event.pointerId);
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    const drag = dragRef.current;
    if (drag && !drag.moved && point) {
      const arrow = arrowRef.current;
      const wrap = wrapRef.current;
      const rect = wrap?.getBoundingClientRect();
      const onArrow =
        arrow != null &&
        rect != null &&
        Math.hypot(
          point.x - rect.left - arrow.x,
          point.y - rect.top - arrow.y,
        ) <= 26;

      if (onArrow && arrow) {
        focusOn(arrow.id);
      } else {
        const target = pickHit(point.x, point.y);
        selectedRef.current = target ? target.id : null;
        onSelect(target ? target.id : null);
      }
    }

    if (pointersRef.current.size === 1) {
      const remaining = [...pointersRef.current.values()][0];
      if (remaining) {
        dragRef.current = {
          x: remaining.x,
          y: remaining.y,
          heading: viewRef.current.heading,
          pitch: viewRef.current.pitch,
          moved: true,
        };
      }
    } else if (pointersRef.current.size === 0) {
      dragRef.current = null;
    }
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) {
      dragRef.current = null;
      pinchRef.current = null;
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = 4;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      viewRef.current.heading = normalizeDegrees(
        viewRef.current.heading - step,
      );
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      viewRef.current.heading = normalizeDegrees(
        viewRef.current.heading + step,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      viewRef.current.pitch = clamp(
        viewRef.current.pitch + step,
        -88,
        88,
      );
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      viewRef.current.pitch = clamp(
        viewRef.current.pitch - step,
        -88,
        88,
      );
    } else if (event.key === "+" || event.key === "=") {
      zoom(0.9);
    } else if (event.key === "-") {
      zoom(1.1);
    } else if (event.key === "Escape") {
      selectedRef.current = null;
      onSelect(null);
    }
  };

  return {
    reset,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onKeyDown,
  };
}

export default function SkyImmersiveView({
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
  focus,
  onSelect,
  fullscreen = false,
  onToggleFullscreen,
}: SkyImmersiveViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const skyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<GlResources | null>(null);
  const sceneRef = useRef<Scene>({
    horizonAltDeg: 0,
    stars: [],
    dso: [],
    bodies: [],
    lines: [],
    constellationLabels: [],
    showers: [],
    ecliptic: [],
  });
  const viewRef = useRef<ViewPose>({ ...DEFAULT_POSE });
  const hitsRef = useRef<HitTarget[]>([]);
  const selectedRef = useRef<string | null>(null);
  const arrowRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const appliedFocusRef = useRef(-1);

  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef<{
    x: number;
    y: number;
    heading: number;
    pitch: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);

  const orientation = useDeviceOrientation();
  const { poseRef, stop: stopOrientation } = orientation;
  const sensorActiveRef = useRef(false);

  const [glReady, setGlReady] = useState(false);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    sensorActiveRef.current = orientation.active;
  }, [orientation.active]);

  // Keep the controlled selection in sync with the render loop.
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const focusOn = useCallback(
    (id: string) => {
      const target = scenePosition(sceneRef.current, id);
      if (!target) return;
      const { alt, az } = azAltFromEnu(target);
      stopOrientation();
      viewRef.current.heading = az;
      viewRef.current.pitch = clamp(alt, -88, 88);
    },
    [stopOrientation],
  );

  // ── Build the scene from equatorial catalog coordinates ──────────
  const scene = useMemo<Scene>(
    () =>
      buildScene({
        stars,
        dso,
        constellations,
        showers,
        planets,
        sun,
        moon,
        now,
        latitude,
        longitude,
        elevationM,
      }),
    [
      stars,
      dso,
      constellations,
      showers,
      planets,
      sun,
      moon,
      now,
      latitude,
      longitude,
      elevationM,
    ],
  );

  // ── WebGL resources ──────────────────────────────────────────────
  useEffect(() => {
    const canvas = skyCanvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    if (!gl) {
      setWebglError(true);
      return;
    }

    const resources = createGlResources(gl);
    if (!resources) {
      setWebglError(true);
      return;
    }

    glRef.current = resources;
    setGlReady(true);

    return () => {
      disposeGlResources(resources);
      glRef.current = null;
    };
  }, []);

  // ── Upload the scene when it changes ─────────────────────────────
  useEffect(() => {
    sceneRef.current = scene;
    const resources = glRef.current;
    if (!resources || !glReady) return;
    uploadScene(resources, scene, layers);
  }, [scene, glReady, layers]);

  // A search hit asks the camera to swing onto the object. Tap selections do
  // not recenter, so looking around never fights the user's finger. Declared
  // after the scene upload so `sceneRef` already holds the current scene,
  // which also covers a selection made before this view mounted.
  useEffect(() => {
    if (!focus) return;
    if (appliedFocusRef.current === focus.nonce) return;
    appliedFocusRef.current = focus.nonce;
    focusOn(focus.id);
  }, [focus, focusOn]);

  // ── Frame loop: WebGL sky + Canvas2D labels/HUD ──────────────────
  const drawFrame = useCallback(
    (withOverlay: boolean) => {
      renderImmersiveFrame({
        wrap: wrapRef.current,
        sky: skyCanvasRef.current,
        overlay: overlayCanvasRef.current,
        viewRef,
        poseRef,
        sensorActiveRef,
        glRef,
        sceneRef,
        layers,
        hitsRef,
        arrowRef,
        selectedRef,
        withOverlay,
      });
    },
    [poseRef, layers],
  );

  // Draw once whenever the scene changes so a throttled or background tab
  // still shows a correct frame, even before the animation loop resumes.
  useEffect(() => {
    drawFrame(true);
  }, [drawFrame, scene, glReady]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => drawFrame(true));
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [drawFrame]);

  useEffect(() => {
    let raf = 0;
    let lastOverlay = 0;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const overlayDue = time - lastOverlay >= 32;
      if (overlayDue) lastOverlay = time;
      drawFrame(overlayDue);
    };
    drawFrame(true);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [drawFrame]);

  // ── Interaction: drag, pinch, wheel, keyboard, tap-to-identify ───
  const zoom = useCallback((factor: number) => {
    viewRef.current.fov = clamp(
      viewRef.current.fov * factor,
      MIN_FOV,
      MAX_FOV,
    );
  }, []);

  // Native listener so the wheel zooms the sky instead of scrolling the page.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoom(event.deltaY > 0 ? 1.08 : 0.92);
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
  }, [zoom]);

  const {
    reset,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onKeyDown,
  } = useImmersiveGestures({
    wrapRef,
    viewRef,
    pointersRef,
    dragRef,
    pinchRef,
    arrowRef,
    hitsRef,
    selectedRef,
    sensorActiveRef,
    focusOn,
    stopOrientation,
    onSelect,
    zoom,
  });

  const sensorStatusText = getSensorStatusText(orientation);

  return (
    <div className={fullscreen ? "h-full" : undefined}>
      <div
        ref={wrapRef}
        className={`relative w-full touch-none overflow-hidden border-base-content/10 bg-base-100 select-none ${
          fullscreen ? "h-full rounded-none border-0" : "rounded-xl border"
        }`}
        style={
          fullscreen
            ? { height: "100%", minHeight: 0 }
            : { height: "min(72vh, 720px)", minHeight: 420 }
        }
        role="application"
        aria-label={`Immersive sky view for this location: ${scene.stars.length} stars, ${scene.dso.length} deep-sky objects, ${scene.bodies.length} solar-system bodies. Below-horizon objects are dimmed. Drag to look, pinch or scroll to zoom, tap to identify.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <canvas
          ref={skyCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        <ImmersiveHud
          statusText={sensorStatusText}
          webglError={webglError}
          orientation={orientation}
          zoom={zoom}
          reset={reset}
          fullscreen={fullscreen}
          onToggleFullscreen={onToggleFullscreen}
        />
      </div>

      {!fullscreen && (
        <p className="text-base-content/60 mt-2 text-center text-xs leading-relaxed">
          Point your phone at the sky and tap <strong>Use compass</strong> to
          follow the device. Drag to look around, pinch or scroll to zoom, and
          tap a dot to identify it.
        </p>
      )}
    </div>
  );
}
