// Phase-disc drawing shared by the top-down and immersive sky views.

export interface PhaseDiscStyle {
  /** Colour of the unlit part of the disc. */
  dark?: string;
  /** Colour of the sunlit part of the disc. */
  light?: string;
  /** Optional outline colour. */
  outline?: string;
  outlineWidth?: number;
}

/**
 * Half-width of the projected terminator ellipse. `fraction` is the lit
 * fraction of the disc (0 = new, 0.5 = half, 1 = full).
 */
export function terminatorSemiAxis(radius: number, fraction: number): number {
  const lit = Math.max(0, Math.min(1, fraction));
  return radius * Math.abs(1 - 2 * lit);
}

/**
 * Draw a phase disc centred on (x, y). The lit limb faces the Sun; pass the
 * screen-space angle from the body toward the Sun in radians.
 */
export function drawPhaseDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  fraction: number,
  sunAngleRad: number,
  style: PhaseDiscStyle = {},
): void {
  const lit = Math.max(0, Math.min(1, fraction));
  const semiAxis = terminatorSemiAxis(radius, lit);

  ctx.save();
  ctx.translate(x, y);

  // Unlit sphere.
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = style.dark ?? "rgba(30,41,59,0.95)";
  ctx.fill();

  ctx.rotate(sunAngleRad);

  // Lit region: the sunward limb semicircle joined to the terminator.
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
  if (lit >= 0.5) {
    // Gibbous: the terminator bulges away from the Sun.
    ctx.ellipse(
      0,
      0,
      semiAxis,
      radius,
      0,
      Math.PI / 2,
      (3 * Math.PI) / 2,
      false,
    );
  } else {
    // Crescent: the terminator bulges toward the Sun.
    ctx.ellipse(
      0,
      0,
      semiAxis,
      radius,
      0,
      Math.PI / 2,
      -Math.PI / 2,
      true,
    );
  }
  ctx.closePath();
  ctx.fillStyle = style.light ?? "rgba(226,232,240,0.98)";
  ctx.fill();

  if (style.outline) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = style.outlineWidth ?? 1;
    ctx.stroke();
  }

  ctx.restore();
}
