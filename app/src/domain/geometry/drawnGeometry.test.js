// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layoutEngineFor } from "../layout";
import { drawnSizes, RELATION_GAP, routeToOutlines } from "./drawnGeometry";

const node = (id, label, shape) => ({
  id,
  label,
  shape,
  role: shape === "diamond" ? "Decision" : "Process",
  style: null,
  className: null,
});
const edge = (source, target, label = null) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label,
});

// Shortest distance from a point outside a box to the diamond drawn in it. By symmetry this is the
// distance to the side facing the point's quadrant.
function distanceToDiamond(box, point) {
  const halfWidth = box.width / 2;
  const halfHeight = box.height / 2;
  const dx = Math.abs(point.x - (box.x + halfWidth));
  const dy = Math.abs(point.y - (box.y + halfHeight));
  return (
    (dx * halfHeight + dy * halfWidth - halfWidth * halfHeight) /
    Math.hypot(halfWidth, halfHeight)
  );
}

// Shortest distance from a point outside a box to the box.
function distanceToBox(box, point) {
  const dx = Math.max(box.x - point.x, 0, point.x - (box.x + box.width));
  const dy = Math.max(box.y - point.y, 0, point.y - (box.y + box.height));
  return Math.hypot(dx, dy);
}

describe("relations meeting a node", () => {
  it("end just outside the shape drawn in its box, clear of the selection ring", () => {
    const graphModel = {
      nodes: [
        node("A", "Start here", "squareRect"),
        node("B", "Decide?", "diamond"),
        node("C", "Left", "squareRect"),
        node("D", "Right", "squareRect"),
      ],
      edges: [
        edge("A", "B"),
        edge("B", "C", "yes"),
        edge("B", "D"),
        edge("D", "B"),
      ],
      classDefs: [],
    };
    const positioned = layoutEngineFor("Flowchart", "dagre").layout(
      graphModel,
      drawnSizes(graphModel),
    );
    const outlines = new Map(
      graphModel.nodes.map((n) => [
        n.id,
        { shape: n.shape, box: positioned.nodes.find((p) => p.id === n.id) },
      ]),
    );
    const distanceTo = (id, point) => {
      const { shape, box } = outlines.get(id);
      return shape === "diamond"
        ? distanceToDiamond(box, point)
        : distanceToBox(box, point);
    };

    for (const edge of graphModel.edges) {
      const route = positioned.edges.find((e) => e.id === edge.id).points;
      const drawn = routeToOutlines(
        route,
        outlines.get(edge.source),
        outlines.get(edge.target),
      );
      // Exactly the gap from a diamond's side, at least the gap from a box.
      for (const [id, end] of [
        [edge.source, drawn[0]],
        [edge.target, drawn.at(-1)],
      ]) {
        if (outlines.get(id).shape === "diamond")
          expect(distanceTo(id, end)).toBeCloseTo(RELATION_GAP, 6);
        else
          expect(distanceTo(id, end)).toBeGreaterThanOrEqual(
            RELATION_GAP - 1e-9,
          );
      }
    }
  });
});

describe("labels with line breaks", () => {
  it("size by their longest line and grow with every extra line", () => {
    const one = drawnSizes({
      nodes: [node("a", "A label that is long", "squareRect")],
      edges: [edge("a", "a", "go")],
    });
    const two = drawnSizes({
      nodes: [node("a", "A label that is long\nshort", "squareRect")],
      edges: [edge("a", "a", "go\non")],
    });
    expect(two.nodes.get("a").width).toBe(one.nodes.get("a").width);
    expect(two.nodes.get("a").height).toBeGreaterThan(
      one.nodes.get("a").height,
    );
    expect(two.labels.get("a-a").height).toBe(2 * one.labels.get("a-a").height);
  });
});
