// @vitest-environment node
import { describe, expect, it } from "vitest";
import { drawnSizes } from "../geometry/drawnGeometry";
import { MindmapLayout } from "./MindmapLayout";

const idea = (id, label = id) => ({ id, label, type: "Plain", role: null });
const branch = (source, target) => ({
  id: `B_${source}_${target}`,
  source,
  target,
  relation: "branch",
});
const mindmap = (children, layoutStyle) => ({
  nodes: [
    idea("root"),
    ...children.map((id) => idea(id)),
    idea("A1"),
    idea("A2"),
  ],
  edges: [
    ...children.map((id) => branch("root", id)),
    branch("A", "A1"),
    branch("A", "A2"),
  ],
  subgraphs: [],
  ...(layoutStyle && { layoutStyle }),
});
const laidOut = (graph) => MindmapLayout.layout(graph, drawnSizes(graph));
const centers = (graph) =>
  Object.fromEntries(
    laidOut(graph).nodes.map((n) => [
      n.id,
      { x: n.x + n.width / 2, y: n.y + n.height / 2 },
    ]),
  );
const angle = (at, id, from = "root") =>
  Math.atan2(at[id].y - at[from].y, at[id].x - at[from].x);
const distance = (at, id, from = "root") =>
  Math.hypot(at[id].x - at[from].x, at[id].y - at[from].y);

describe("radial mindmap layout", () => {
  it("puts the root's branches around it, clockwise from the top", () => {
    const at = centers(mindmap(["A", "B", "C", "D"]));
    // Clockwise from the top is the angle going up from -90°, round to 270°.
    const turned = ["A", "B", "C", "D"].map(
      (id) => (angle(at, id) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI),
    );
    expect(turned).toEqual([...turned].sort((a, b) => a - b));
    // They spread all around the root, not to one side.
    expect(Math.max(...turned) - Math.min(...turned)).toBeGreaterThan(Math.PI);
  });

  it("puts each child further out than its parent, on its parent's side", () => {
    const at = centers(mindmap(["A", "B", "C", "D"]));
    for (const child of ["A1", "A2"]) {
      expect(distance(at, child)).toBeGreaterThan(distance(at, "A"));
      const turn = Math.abs(angle(at, child) - angle(at, "A"));
      expect(Math.min(turn, 2 * Math.PI - turn)).toBeLessThan(Math.PI / 2);
    }
  });

  it("keeps ideas from overlapping, even with long labels", () => {
    const graph = mindmap(["A", "B", "C", "D", "E", "F"]);
    graph.nodes = graph.nodes.map((n) => ({
      ...n,
      label: `${n.id} with a rather long label that wraps`,
    }));
    const boxes = laidOut(graph).nodes;
    for (const a of boxes)
      for (const b of boxes) {
        if (a === b) continue;
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }
  });

  it("draws each branch straight from the middle of an idea to the middle of its child", () => {
    const graph = mindmap(["A", "B"]);
    const positioned = laidOut(graph);
    const root = positioned.nodes.find((n) => n.id === "root");
    const route = positioned.edges.find((e) => e.id === "B_root_A").points;
    expect(route).toHaveLength(2);
    expect(route[0]).toEqual({
      x: root.x + root.width / 2,
      y: root.y + root.height / 2,
    });
    expect(positioned.edgeCurve).toBe("linear");
  });
});

describe("tidy tree mindmap layout", () => {
  it("puts every branch to the right of the root, each child beside its parent", () => {
    const at = centers(mindmap(["A", "B", "C", "D"], "tidy-tree"));
    for (const id of ["A", "B", "C", "D"])
      expect(at[id].x).toBeGreaterThan(at.root.x);
    expect(at.A1.x).toBeGreaterThan(at.A.x);
    expect((at.A1.y + at.A2.y) / 2).toBeCloseTo(at.A.y);
  });
});
