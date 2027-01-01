// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINES, layoutEngineFor, layOut } from "../layout";
import {
  drawnSizes,
  flowchartLabel,
  RELATION_GAP,
  routeToOutlines,
} from "./drawnGeometry";

const node = (id, label, type) => ({
  id,
  label,
  type,
  role: type === "Decision" ? "Decision" : "Process",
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
  it("end just outside the shape drawn in its box, clear of the selection ring", async () => {
    const graphModel = {
      nodes: [
        node("A", "Start here", "Process"),
        node("B", "Decide?", "Decision"),
        node("C", "Left", "Process"),
        node("D", "Right", "Process"),
      ],
      edges: [
        edge("A", "B"),
        edge("B", "C", "yes"),
        edge("B", "D"),
        edge("D", "B"),
      ],
      classDefs: [],
    };
    const positioned = await layOut(
      layoutEngineFor(graphModel, DEFAULT_ENGINES),
      graphModel,
      drawnSizes(graphModel),
    );
    const outlines = new Map(
      graphModel.nodes.map((n) => [
        n.id,
        { type: n.type, box: positioned.nodes.find((p) => p.id === n.id) },
      ]),
    );
    const distanceTo = (id, point) => {
      const { type, box } = outlines.get(id);
      return type === "Decision"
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
        if (outlines.get(id).type === "Decision")
          expect(distanceTo(id, end)).toBeCloseTo(RELATION_GAP, 6);
        else
          expect(distanceTo(id, end)).toBeGreaterThanOrEqual(
            RELATION_GAP - 1e-9,
          );
      }
    }
  });
});

describe("a relation with right angles", () => {
  const box = { x: 0, y: 0, width: 200, height: 100 };
  const other = {
    type: "Process",
    box: { x: 0, y: 300, width: 200, height: 60 },
  };

  it("ends clear of the drawn shape, on its own line", () => {
    for (const type of ["Process", "Decision", "Terminator"]) {
      const route = [
        { x: 160, y: 100 },
        { x: 160, y: 300 },
      ];
      const [start, end] = routeToOutlines(
        route,
        { type, box },
        other,
        "orthogonal",
      );
      expect(start.x).toBeCloseTo(160, 6);
      expect(end.x).toBeCloseTo(160, 6);
      const distance =
        type === "Decision"
          ? distanceToDiamond(box, start)
          : distanceToBox(box, start);
      expect(distance).toBeGreaterThan(RELATION_GAP * 0.5);
      expect(distance).toBeLessThan(RELATION_GAP * 1.5);
    }
  });

  it("keeps half of a line that is too short for the gap", () => {
    const [, end] = routeToOutlines(
      [
        { x: 300, y: 330 },
        { x: 204, y: 330 },
        { x: 200, y: 330 },
      ].slice(1),
      { type: "Process", box: { x: 204, y: 300, width: 100, height: 60 } },
      other,
      "orthogonal",
    );
    expect(end.y).toBe(330);
    expect(end.x).toBeGreaterThan(200);
    expect(end.x).toBeLessThan(204);
  });
});

describe("labels with line breaks", () => {
  it("wraps each written line separately and sizes the node for the displayed lines", () => {
    const text = "Scan\nCollect the data of the chargepoint\n\nDone";
    const shown = "Scan\nCollect the data of the\nchargepoint\n\nDone";
    expect(flowchartLabel(text)).toBe(shown);
    const sizes = drawnSizes({
      nodes: [node("a", text, "Process"), node("b", shown, "Process")],
      edges: [],
    });
    expect(sizes.nodes.get("a")).toEqual(sizes.nodes.get("b"));
    expect(sizes.nodes.get("a").height).toBe(56 + 4 * 20);
  });

  it("wraps long identifiers without splitting a character", () => {
    const prefix = "A".repeat(24);
    expect(flowchartLabel(prefix + "🔌status")).toBe(prefix + "\n🔌status");
  });

  it("size by their longest line and grow with every extra line", () => {
    const one = drawnSizes({
      nodes: [node("a", "A label that is long", "Process")],
      edges: [edge("a", "a", "go")],
    });
    const two = drawnSizes({
      nodes: [node("a", "A label that is long\nshort", "Process")],
      edges: [edge("a", "a", "go\non")],
    });
    expect(two.nodes.get("a").width).toBe(one.nodes.get("a").width);
    expect(two.nodes.get("a").height).toBeGreaterThan(
      one.nodes.get("a").height,
    );
    expect(two.labels.get("a-a").height).toBe(2 * one.labels.get("a-a").height);
  });
});
