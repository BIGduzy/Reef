// @vitest-environment node
import { describe, expect, it } from "vitest";
import { nodeBehaviorFor } from "../flowchart";
import { drawnSizes } from "../geometry/drawnGeometry";
import { DagreAdapter } from "./DagreAdapter";
import { layOut } from "./layoutGraph";

const graphNode = (id, label, type, role) => ({
  id,
  label,
  type,
  role,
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

// Two separate flows from a Start to an End and a Decision, which cover all four node roles.
const GRAPH = {
  nodes: [
    graphNode("Start", "Start", "Terminator", "Start"),
    graphNode("Node2", "New step", "Process", "Process"),
    graphNode("Node3", "New step", "Terminator", "Start"),
    graphNode("Node4", "New step", "Terminator", "End"),
    graphNode("Node5", "New step", "Process", "Process"),
    graphNode("Node6", "New step", "Terminator", "End"),
    graphNode("Node7", "Check", "Decision", "Decision"),
  ],
  edges: [
    edge("Start", "Node2"),
    edge("Node2", "Node7"),
    edge("Node7", "Node4"),
    edge("Node3", "Node5"),
    edge("Node5", "Node6"),
  ],
  classDefs: [],
};

describe("node type (Start/Process/Decision/End) reaching the layout engine", () => {
  it("hands every role-carrying node to DagreAdapter and positions it", async () => {
    const graphModel = GRAPH;
    const roleById = Object.fromEntries(
      graphModel.nodes.map((n) => [n.id, n.role]),
    );

    // Checks that the layout positions every node of the graph model it's given.
    const positioned = await layOut(
      DagreAdapter,
      graphModel,
      drawnSizes(graphModel),
    );
    const positionedIds = positioned.nodes.map((n) => n.id).sort();
    expect(positionedIds).toEqual(Object.keys(roleById).sort());

    for (const node of positioned.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(node.width).toBeGreaterThan(0);
      expect(node.height).toBeGreaterThan(0);
    }
  });

  it("gives each node role its correct connection behaviour", () => {
    const graphModel = GRAPH;

    const behaviorByRole = Object.fromEntries(
      graphModel.nodes.map((n) => [n.role, nodeBehaviorFor(n.role)]),
    );

    // Start only carries the flow forward once and never receives it.
    expect(behaviorByRole.Start).toEqual({ maxOutgoing: 1, maxIncoming: 0 });

    // End receives the flow from any number of steps, and never continues it.
    expect(behaviorByRole.End).toEqual({
      maxOutgoing: 0,
      maxIncoming: Infinity,
    });

    // Process and Decision steps have no limit in either direction.
    expect(behaviorByRole.Process).toEqual({
      maxOutgoing: Infinity,
      maxIncoming: Infinity,
    });
    expect(behaviorByRole.Decision).toEqual({
      maxOutgoing: Infinity,
      maxIncoming: Infinity,
    });
  });
});

describe("a relation from a node to itself", () => {
  it("leaves through the node's bottom, passes its right side and enters through its top", async () => {
    const graphModel = {
      nodes: [
        graphNode("A", "Alpha", "Process", "Process"),
        graphNode("B", "Beta", "Process", "Process"),
      ],
      edges: [edge("A", "A", "again"), edge("A", "B")],
      classDefs: [],
    };
    const positioned = await layOut(
      DagreAdapter,
      graphModel,
      drawnSizes(graphModel),
    );
    const node = positioned.nodes.find((n) => n.id === "A");
    const loop = positioned.edges.find(
      (e) =>
        e.id ===
        graphModel.edges.find((g) => g.source === "A" && g.target === "A").id,
    );
    const centerX = node.x + node.width / 2;

    expect(loop.points[0]).toEqual({ x: centerX, y: node.y + node.height });
    expect(loop.points.at(-1)).toEqual({ x: centerX, y: node.y });
    expect(Math.max(...loop.points.map((p) => p.x))).toBeGreaterThan(
      node.x + node.width,
    );
    expect(loop.labelPos.x).toBeGreaterThan(node.x + node.width);
  });
});

describe("subgraphs", () => {
  const subgraphGraph = {
    nodes: [
      { ...graphNode("a", "A", "Process", "Process"), parent: "outer" },
      { ...graphNode("b", "B", "Process", "Process"), parent: "inner" },
      graphNode("c", "C", "Process", "Process"),
    ],
    subgraphs: [
      { id: "outer", label: "Outer", parent: null },
      { id: "inner", label: "Inner", parent: "outer" },
      { id: "empty", label: "Empty", parent: null },
    ],
    edges: [edge("a", "b"), edge("b", "c"), edge("c", "empty")],
    classDefs: [],
  };
  const contains = (outer, inner) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height;

  it("draws a box around each subgraph's nodes and nested subgraphs, with room for its title", async () => {
    const positioned = await layOut(
      DagreAdapter,
      subgraphGraph,
      drawnSizes(subgraphGraph),
    );
    const box = (id) =>
      positioned.subgraphs.find((s) => s.id === id) ??
      positioned.nodes.find((n) => n.id === id);
    expect(contains(box("outer"), box("a"))).toBe(true);
    expect(contains(box("outer"), box("inner"))).toBe(true);
    expect(contains(box("inner"), box("b"))).toBe(true);
    expect(contains(box("outer"), box("c"))).toBe(false);
    expect(box("b").y - box("inner").y).toBeGreaterThanOrEqual(28);
    expect(box("empty").width).toBeGreaterThan(0);
  });

  it("routes a relation to a subgraph straight between the box centers", async () => {
    const positioned = await layOut(
      DagreAdapter,
      subgraphGraph,
      drawnSizes(subgraphGraph),
    );
    const route = positioned.edges.find((e) => e.id === "c-empty");
    expect(route.points).toHaveLength(2);
    expect(route.labelPos).toBe(null);
    const empty = positioned.subgraphs.find((s) => s.id === "empty");
    const c = positioned.nodes.find((n) => n.id === "c");
    expect(empty.y).toBeGreaterThan(c.y + c.height);
  });

  it("ranks a group even when an outside node also connects to a member", async () => {
    const graph = {
      ...subgraphGraph,
      nodes: [...subgraphGraph.nodes, graphNode("start", "Start", "Process")],
      edges: [
        edge("start", "outer"),
        edge("a", "b"),
        edge("b", "c"),
        edge("outer", "c"),
      ],
    };
    const positioned = await layOut(DagreAdapter, graph, drawnSizes(graph));
    const outer = positioned.subgraphs.find((s) => s.id === "outer");
    const start = positioned.nodes.find((n) => n.id === "start");
    const c = positioned.nodes.find((n) => n.id === "c");
    expect(outer.y).toBeGreaterThan(start.y + start.height);
    expect(c.y).toBeGreaterThan(outer.y + outer.height);
    expect(positioned.edges.map((e) => e.id)).toEqual(
      graph.edges.map((e) => e.id),
    );
  });

  it("orders two groups linked both by their boxes and by individual members", async () => {
    const graph = {
      nodes: ["a", "b", "c", "d"].map((id, i) => ({
        ...graphNode(id, id, "Process"),
        parent: i < 2 ? "left" : "right",
      })),
      subgraphs: [{ id: "left" }, { id: "right" }],
      edges: [edge("left", "right"), edge("a", "c")],
      direction: "LR",
    };
    const positioned = await layOut(DagreAdapter, graph, drawnSizes(graph));
    const [left, right] = positioned.subgraphs;
    expect(right.x).toBeGreaterThan(left.x + left.width);
    expect(positioned.nodes).toHaveLength(4);
    expect(positioned.edges).toHaveLength(2);
  });
});

describe("class relations", () => {
  const cls = (id) => ({ id, label: id, type: "Class", role: null });
  const positionsOf = async (edges, direction) => {
    const graphModel = {
      nodes: [cls("A"), cls("B")],
      edges,
      subgraphs: [],
      direction,
    };
    const positioned = await layOut(
      DagreAdapter,
      graphModel,
      drawnSizes(graphModel),
    );
    return Object.fromEntries(positioned.nodes.map((n) => [n.id, n]));
  };
  const inheritance = (markerFirst) => ({
    id: "e",
    source: "B",
    target: "A",
    relation: "inheritance",
    label: null,
    markerFirst,
  });

  it("rank from the class their text writes first, like Mermaid", async () => {
    // A <|-- B
    const targetFirst = await positionsOf([inheritance(true)]);
    expect(targetFirst.A.y).toBeLessThan(targetFirst.B.y);
    // B --|> A
    const sourceFirst = await positionsOf([inheritance(false)]);
    expect(sourceFirst.B.y).toBeLessThan(sourceFirst.A.y);
  });

  it("put the first written class on the right when the diagram flows right to left", async () => {
    const positions = await positionsOf([inheritance(false)], "RL");
    expect(positions.B.x).toBeGreaterThan(positions.A.x);
  });
});

describe("subgraphs with a direction of their own", () => {
  const process = (id, parent = null) => ({
    id,
    label: id,
    type: "Process",
    role: "Process",
    style: null,
    className: null,
    parent,
  });
  const arrow = (source, target) => ({
    id: `${source}-${target}`,
    source,
    target,
    relation: "arrow",
    label: null,
  });
  const model = (edges) => ({
    nodes: [
      process("start"),
      process("a", "row"),
      process("b", "row"),
      process("c", "row"),
    ],
    subgraphs: [
      {
        id: "row",
        label: "Row",
        parent: null,
        direction: "LR",
        style: null,
        className: null,
      },
    ],
    edges: [arrow("a", "b"), arrow("b", "c"), ...edges],
    classDefs: [],
  });
  const laidOut = async (graphModel) => {
    const positioned = await layOut(
      DagreAdapter,
      graphModel,
      drawnSizes(graphModel),
    );
    return {
      positioned,
      box: (id) =>
        positioned.nodes.find((n) => n.id === id) ??
        positioned.subgraphs.find((s) => s.id === id),
    };
  };

  it("flow that way when nothing crosses into them, and their box holds their content", async () => {
    const { box } = await laidOut(model([arrow("start", "row")]));
    expect(box("a").x).toBeLessThan(box("b").x);
    expect(box("b").x).toBeLessThan(box("c").x);
    expect(Math.abs(box("a").y - box("c").y)).toBeLessThan(1);
    const row = box("row");
    for (const id of ["a", "b", "c"]) {
      expect(box(id).x).toBeGreaterThanOrEqual(row.x);
      expect(box(id).x + box(id).width).toBeLessThanOrEqual(row.x + row.width);
      expect(box(id).y).toBeGreaterThan(row.y);
      expect(box(id).y + box(id).height).toBeLessThanOrEqual(
        row.y + row.height,
      );
    }
    // The relation to the subgraph itself runs to its box, below the start.
    expect(box("row").y).toBeGreaterThan(box("start").y);
  });

  it("follow the diagram when a relation crosses into them, like Mermaid", async () => {
    const { box } = await laidOut(model([arrow("start", "a")]));
    expect(box("a").y).toBeLessThan(box("b").y);
    expect(box("b").y).toBeLessThan(box("c").y);
  });
});

describe("relations between the same two nodes", () => {
  it("stacks their labels where they share a route, so no label covers another", async () => {
    const node = (id) => ({ id, label: id, type: "Process", parent: null });
    const edge = (id, label) => ({
      id,
      source: "A",
      target: "B",
      relation: "arrow",
      label,
    });
    const graphModel = {
      nodes: [node("A"), node("B")],
      edges: [
        edge("e1", "a long label for the first relation"),
        edge("e2", "second"),
        edge("e3", null),
      ],
    };
    const sizes = drawnSizes(graphModel);
    const positioned = await layOut(DagreAdapter, graphModel, sizes);
    const [first, second, third] = positioned.edges;
    expect(third.labelPos).toBe(null);
    expect(first.labelPos.x).toBe(second.labelPos.x);
    const gap = second.labelPos.y - first.labelPos.y;
    expect(gap).toBeGreaterThanOrEqual(
      (sizes.labels.get("e1").height + sizes.labels.get("e2").height) / 2,
    );
    const [a, b] = positioned.nodes;
    expect(first.labelPos.y).toBeGreaterThan(a.y + a.height);
    expect(second.labelPos.y).toBeLessThan(b.y);
  });
});
