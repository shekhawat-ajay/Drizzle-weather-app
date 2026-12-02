import { describe, expect, it } from "vitest";
import { layoutLabels, type LabelCandidate } from "./labels";

const measure = (text: string) => text.length * 6;

function candidate(overrides: Partial<LabelCandidate> = {}): LabelCandidate {
  return {
    text: "Star",
    x: 100,
    y: 100,
    font: "10px sans-serif",
    color: "#fff",
    priority: 10,
    align: "left",
    baseline: "middle",
    ...overrides,
  };
}

const baseOptions = {
  width: 400,
  height: 300,
  measure,
  offsets: [[0, 0]] as ReadonlyArray<readonly [number, number]>,
};

describe("layoutLabels", () => {
  it("places a label that fits", () => {
    const placed = layoutLabels([candidate()], baseOptions);
    expect(placed).toHaveLength(1);
    expect(placed[0]?.x).toBe(100);
    expect(placed[0]?.y).toBe(100);
    expect(placed[0]?.width).toBe(24);
  });

  it("drops labels that fall outside the viewport", () => {
    const placed = layoutLabels([candidate({ x: 398, y: 100 })], baseOptions);
    expect(placed).toHaveLength(0);
  });

  it("keeps the higher-priority label when two overlap", () => {
    const placed = layoutLabels(
      [
        candidate({ text: "Low", priority: 1 }),
        candidate({ text: "High", priority: 99 }),
      ],
      baseOptions,
    );
    expect(placed).toHaveLength(1);
    expect(placed[0]?.text).toBe("High");
  });

  it("tries alternate offsets to avoid a collision", () => {
    const placed = layoutLabels(
      [
        candidate({ text: "First", priority: 10 }),
        candidate({ text: "Second", priority: 9 }),
      ],
      {
        ...baseOptions,
        offsets: [
          [0, 0],
          [0, 20],
        ],
      },
    );
    expect(placed).toHaveLength(2);
    const second = placed.find((label) => label.text === "Second");
    expect(second?.y).toBe(120);
  });

  it("accounts for centre alignment when building the collision box", () => {
    const placed = layoutLabels(
      [
        candidate({ text: "AB", align: "center", priority: 10 }),
        candidate({ text: "CD", align: "center", priority: 9 }),
      ],
      baseOptions,
    );
    expect(placed).toHaveLength(1);
    expect(placed[0]?.text).toBe("AB");
  });

  it("does not mutate the candidate order", () => {
    const input = [
      candidate({ text: "Low", priority: 1 }),
      candidate({ text: "High", priority: 99 }),
    ];
    layoutLabels(input, baseOptions);
    expect(input[0]?.text).toBe("Low");
  });
});
