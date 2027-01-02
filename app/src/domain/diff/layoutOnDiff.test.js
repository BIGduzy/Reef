// @vitest-environment node
import { describe, expect, it } from "vitest";
import { EMPTY_GRAPH, layoutOnDiff, reviewRoutes, diffGraphs } from "./index";

const node = (id) => ({
  id,
  label: id,
  type: "Process",
  className: null,
  parent: null,
  style: null,
});
const edge = (id, source, target) => ({
  id,
  source,
  target,
  relation: "arrow",
  label: null,
});
const box = (id, x, y) => ({ id, x, y, width: 200, height: 60 });

describe("the current graph on the layout of a diff", () => {
  const current = {
    ...EMPTY_GRAPH,
    nodes: [node("A"), node("B")],
    edges: [edge("e1", "A", "B"), edge("e2", "B", "A")],
  };
  const incoming = {
    ...EMPTY_GRAPH,
    nodes: [node("A"), node("B"), node("C")],
    edges: [edge("x1", "A", "B")],
  };
  const positioned = {
    nodes: [box("A", 0, 0), box("C", 300, 0), box("B", 0, 200)],
    edges: [
      { id: "x1", points: [{ x: 1, y: 1 }], labelPos: null },
      { id: "removed:e2", points: [{ x: 2, y: 2 }], labelPos: null },
    ],
    subgraphs: [],
    edgeCurve: "basis",
  };

  it("centers each node where the diff placed it, at its own size", () => {
    const layout = layoutOnDiff(current, incoming, positioned);
    const a = layout.nodes.find((n) => n.id === "A");
    expect(a.x + a.width / 2).toBe(100);
    expect(a.y + a.height / 2).toBe(30);
    expect(layout.nodes.map((n) => n.id)).toEqual(["A", "B"]);
  });

  it("gives each edge the route of the edge with the same ends, kept or removed", () => {
    const layout = layoutOnDiff(current, incoming, positioned);
    expect(layout.edges).toEqual([
      { id: "e1", points: [{ x: 1, y: 1 }], labelPos: null },
      { id: "e2", points: [{ x: 2, y: 2 }], labelPos: null },
    ]);
  });

  it("gives an edge its own route when one was added before it between the same nodes", () => {
    const labelled = (id, label) => ({ ...edge(id, "A", "B"), label });
    const layout = layoutOnDiff(
      { ...current, edges: [labelled("e1", "one")] },
      {
        ...incoming,
        edges: [labelled("x1", "new"), labelled("x2", "one")],
      },
      {
        ...positioned,
        edges: [
          { id: "x1", points: [{ x: 1, y: 1 }], labelPos: null },
          { id: "x2", points: [{ x: 2, y: 2 }], labelPos: null },
        ],
      },
    );
    expect(layout.edges).toEqual([
      { id: "e1", points: [{ x: 2, y: 2 }], labelPos: null },
    ]);
  });

  it("is null when the diff's layout misses a node", () => {
    const missing = { ...positioned, nodes: [box("A", 0, 0)] };
    expect(layoutOnDiff(current, incoming, missing)).toBe(null);
  });
});

it("routes a reconnected item separately in the same layout without pairing parallel labels", () => {
  const before = {
    ...EMPTY_GRAPH,
    can: { stableIds: true },
    nodes: ["A", "B", "C"].map(node),
    edges: [edge("e1", "A", "B"), edge("e2", "A", "B")],
  };
  const after = {
    ...before,
    edges: [edge("e2", "A", "B"), edge("e1", "A", "C")],
  };
  const diff = diffGraphs(before, after);
  expect([...diff.marks.edges]).toEqual([["e1", "changed"]]);
  const { graph, extra } = reviewRoutes(diff);
  expect([...extra]).toEqual(["removed:e1"]);
  const positioned = {
    nodes: before.nodes.map((n, i) => box(n.id, i * 100, 0)),
    edges: graph.edges.map((e) => ({ ...e, points: [] })),
  };
  expect(
    layoutOnDiff(before, after, positioned).edges.map((e) => [e.id, e.target]),
  ).toEqual([
    ["e1", "B"],
    ["e2", "B"],
  ]);
  expect(diff.graph.edges.find((e) => e.id === "e1").target).toBe("C");
});
