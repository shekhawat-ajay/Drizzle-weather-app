export interface LabelCandidate {
  text: string;
  x: number;
  y: number;
  font: string;
  color: string;
  priority: number;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
}

export interface PlacedLabel extends LabelCandidate {
  width: number;
  height: number;
}

export interface LabelLayoutOptions {
  width: number;
  height: number;
  /** Measure text width for a given CSS font string. */
  measure: (text: string, font: string) => number;
  padding?: number;
  offsets?: ReadonlyArray<readonly [number, number]>;
}

const DEFAULT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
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

function fontSize(font: string): number {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  return match?.[1] ? Number.parseFloat(match[1]) : 10;
}

/**
 * Greedy, priority-ordered label placement with collision boxes. A label that
 * cannot fit at any candidate offset is dropped rather than drawn on top of
 * another label.
 */
export function layoutLabels(
  candidates: readonly LabelCandidate[],
  options: LabelLayoutOptions,
): PlacedLabel[] {
  const padding = options.padding ?? 2;
  const offsets = options.offsets ?? DEFAULT_OFFSETS;
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
  const placed: PlacedLabel[] = [];
  const boxes: Array<[number, number, number, number]> = [];

  for (const candidate of sorted) {
    const width = options.measure(candidate.text, candidate.font);
    const height = fontSize(candidate.font);

    for (const [offsetX, offsetY] of offsets) {
      const x = candidate.x + offsetX;
      const y = candidate.y + offsetY;

      let left = x;
      if (candidate.align === "center") left -= width / 2;
      else if (candidate.align === "right") left -= width;

      let top = y - height / 2;
      if (candidate.baseline === "bottom") top = y - height;
      else if (candidate.baseline === "top") top = y;

      const box: [number, number, number, number] = [
        left - padding,
        top - padding,
        left + width + padding,
        top + height + padding,
      ];

      if (
        box[0] < 0 ||
        box[1] < 0 ||
        box[2] > options.width ||
        box[3] > options.height
      ) {
        continue;
      }

      const collides = boxes.some(
        (other) =>
          !(
            box[2] < other[0] ||
            box[0] > other[2] ||
            box[3] < other[1] ||
            box[1] > other[3]
          ),
      );
      if (collides) continue;

      boxes.push(box);
      placed.push({ ...candidate, x, y, width, height });
      break;
    }
  }

  return placed;
}
