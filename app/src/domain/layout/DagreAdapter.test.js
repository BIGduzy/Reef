// @vitest-environment node
import { describe, expect, it } from "vitest";
import { nodeBehaviorFor } from "../flowchart";
import { drawnSizes } from "../geometry/drawnGeometry";
import { DagreAdapter } from "./DagreAdapter";

const graphNode = (id, label, shape, role) => ({
  id,
  label,
  shape,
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
    graphNode("Start", "Start", "stadium", "Start"),
    graphNode("Node2", "New step", "squareRect", "Process"),
    graphNode("Node3", "New step", "stadium", "Start"),
    graphNode("Node4", "New step", "stadium", "End"),
    graphNode("Node5", "New step", "squareRect", "Process"),
    graphNode("Node6", "New step", "stadium", "End"),
    graphNode("Node7", "Check", "diamond", "Decision"),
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
  it("hands every role-carrying node to DagreAdapter and positions it", () => {
    const graphModel = GRAPH;
    const roleById = Object.fromEntries(
      graphModel.nodes.map((n) => [n.id, n.role]),
    );

    // Checks that the layout positions every node of the graph model it's given.
    const positioned = DagreAdapter.layout(graphModel, drawnSizes(graphModel));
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

    // End only ever receives the flow once, and never continues it.
    expect(behaviorByRole.End).toEqual({ maxOutgoing: 0, maxIncoming: 1 });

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
  it("leaves through the node's bottom, passes its right side and enters through its top", () => {
    const graphModel = {
      nodes: [
        graphNode("A", "Alpha", "squareRect", "Process"),
        graphNode("B", "Beta", "squareRect", "Process"),
      ],
      edges: [edge("A", "A", "again"), edge("A", "B")],
      classDefs: [],
    };
    const positioned = DagreAdapter.layout(graphModel, drawnSizes(graphModel));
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
