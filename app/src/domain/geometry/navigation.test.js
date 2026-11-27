// @vitest-environment node
import { describe, expect, it } from "vitest";
import { nearestInDirection, nearestLineInDirection } from "./navigation";

const box = (id, x, y, width = 100, height = 50) => ({
  id,
  x,
  y,
  width,
  height,
});

describe("nearestInDirection", () => {
  // Parse sits above and a little left of Layout. End sits on Layout's row, far to the left.
  const parse = box("Parse", 300, 0);
  const layout = box("Layout", 400, 150);
  const end = box("End", -200, 150);
  const boxes = [parse, layout, end];

  it("prefers a box in the same row over a closer one in another row", () => {
    expect(nearestInDirection(boxes, layout, "left", "Layout")).toBe("End");
  });

  it("falls back to the nearest box in that direction, steps to the side counting double", () => {
    expect(nearestInDirection(boxes, end, "up", "End")).toBe("Parse");
    expect(nearestInDirection(boxes, layout, "down", "Layout")).toBe(null);
  });

  it("looks from a point too, such as the label of a relation", () => {
    const point = { x: 360, y: 100, width: 0, height: 0 };
    expect(nearestInDirection(boxes, point, "down")).toBe("Layout");
    expect(nearestInDirection(boxes, point, "up")).toBe("Parse");
  });
});

describe("nearestLineInDirection", () => {
  it("prefers the line that runs up to the box over one whose middle is closer", () => {
    // Two relations fan out from one node above. Their middles sit near that node, so the middle of
    // the line to B lies right above A, but only the line to A reaches A.
    const a = box("A", 0, 300);
    const toA = {
      id: "toA",
      points: [
        { x: 250, y: 0 },
        { x: 150, y: 150 },
        { x: 50, y: 300 },
      ],
    };
    const toB = {
      id: "toB",
      points: [
        { x: 250, y: 0 },
        { x: 60, y: 200 },
        { x: -300, y: 300 },
      ],
    };
    expect(nearestLineInDirection([toA, toB], a, "up")).toBe("toA");
  });
});
