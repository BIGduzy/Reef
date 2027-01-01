// @vitest-environment node
import { describe, expect, it } from "vitest";
import { drawnSizes } from "../geometry/drawnGeometry";
import { layOut } from "./layoutGraph";
import { RadialLayout, TidyTreeLayout } from "./treeLayouts";

const idea = (id, label = id) => ({ id, label, type: "Plain", role: null });
const branch = (source, target) => ({
  id: `B_${source}_${target}`,
  source,
  target,
  relation: "branch",
});
const mindmap = (children) => ({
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
});
const laidOut = (graph, engine = RadialLayout) =>
  layOut(engine, graph, drawnSizes(graph));
const centers = async (graph, engine) =>
  Object.fromEntries(
    (await laidOut(graph, engine)).nodes.map((n) => [
      n.id,
      { x: n.x + n.width / 2, y: n.y + n.height / 2 },
    ]),
  );
const angle = (at, id, from = "root") =>
  Math.atan2(at[id].y - at[from].y, at[id].x - at[from].x);
const distance = (at, id, from = "root") =>
  Math.hypot(at[id].x - at[from].x, at[id].y - at[from].y);

describe("radial mindmap layout", () => {
  it("puts the root's branches around it, clockwise from the top", async () => {
    const at = await centers(mindmap(["A", "B", "C", "D"]));
    // Clockwise from the top is the angle going up from -90°, round to 270°.
    const turned = ["A", "B", "C", "D"].map(
      (id) => (angle(at, id) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI),
    );
    expect(turned).toEqual([...turned].sort((a, b) => a - b));
    // They spread all around the root, not to one side.
    expect(Math.max(...turned) - Math.min(...turned)).toBeGreaterThan(Math.PI);
  });

  it("puts each child further out than its parent, on its parent's side", async () => {
    const at = await centers(mindmap(["A", "B", "C", "D"]));
    for (const child of ["A1", "A2"]) {
      expect(distance(at, child)).toBeGreaterThan(distance(at, "A"));
      const turn = Math.abs(angle(at, child) - angle(at, "A"));
      expect(Math.min(turn, 2 * Math.PI - turn)).toBeLessThan(Math.PI / 2);
    }
  });

  it("keeps ideas from overlapping, even with long labels", async () => {
    const graph = mindmap(["A", "B", "C", "D", "E", "F"]);
    graph.nodes = graph.nodes.map((n) => ({
      ...n,
      label: `${n.id} with a rather long label that wraps`,
    }));
    const { nodes: boxes } = await laidOut(graph);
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

  it("draws each branch straight from the middle of an idea to the middle of its child", async () => {
    const graph = mindmap(["A", "B"]);
    const positioned = await laidOut(graph);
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
  it("puts every branch to the right of the root, each child beside its parent", async () => {
    const at = await centers(mindmap(["A", "B", "C", "D"]), TidyTreeLayout);
    for (const id of ["A", "B", "C", "D"])
      expect(at[id].x).toBeGreaterThan(at.root.x);
    expect(at.A1.x).toBeGreaterThan(at.A.x);
    expect((at.A1.y + at.A2.y) / 2).toBeCloseTo(at.A.y);
  });
});
