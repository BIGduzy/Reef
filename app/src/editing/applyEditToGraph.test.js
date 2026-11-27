// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyEditToGraph, nextClassName } from "./applyEditToGraph";

const graph = {
  nodes: [
    { id: "A", label: "A", type: "Process", className: "Warn" },
    { id: "B", label: "B", type: "Process", className: null },
    { id: "Node3", label: "C", type: "Process", className: "Warn" },
  ],
  edges: [
    { id: "Edge1", source: "A", target: "B", relation: "arrow", label: null },
    {
      id: "L_B_C_0",
      source: "B",
      target: "Node3",
      relation: "arrow",
      label: "go",
    },
  ],
  classDefs: [
    {
      name: "Warn",
      style: { fill: "#ffcc00", stroke: "#997a00", color: "#000000" },
    },
  ],
};

const apply = (command) => applyEditToGraph(graph, command);

describe("applyEditToGraph", () => {
  it("setNodeType refuses a type whose role the node's relations don't fit", () => {
    const flow = {
      ...graph,
      edges: [
        { id: "e1", source: "A", target: "B" },
        { id: "e2", source: "B", target: "Node3" },
      ],
    };
    expect(
      applyEditToGraph(flow, {
        kind: "setNodeType",
        node: "B",
        type: "Terminator",
      }),
    ).toBe(flow);
  });

  it("node commands change one node", () => {
    expect(
      apply({ kind: "setNodeType", node: "B", type: "Decision" }).nodes[1].type,
    ).toBe("Decision");
    expect(
      apply({ kind: "setNodeLabel", node: "B", label: "Bee" }).nodes[1].label,
    ).toBe("Bee");
    expect(
      apply({ kind: "setNodeClass", node: "B", className: "Warn" }).nodes[1]
        .className,
    ).toBe("Warn");
  });

  it("deleteNode removes the node and its relations", () => {
    const next = apply({ kind: "deleteNode", node: "B" });
    expect(next.nodes.map((n) => n.id)).toEqual(["A", "Node3"]);
    expect(next.edges).toEqual([]);
  });

  it('addNodeFrom adds the first free NodeN as a "New step" and a relation to it', () => {
    const next = apply({ kind: "addNodeFrom", source: "B" });
    expect(next.nodes.at(-1)).toEqual({
      id: "Node4",
      label: "New step",
      type: "Process",
      style: null,
      className: null,
    });
    expect(next.edges.at(-1)).toEqual({
      id: "Edge3",
      source: "B",
      target: "Node4",
      relation: "arrow",
      label: null,
    });
  });

  it("addNodeFrom adds the new node to the source's subgraph", () => {
    const inBox = {
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === "B" ? { ...n, parent: "box" } : n,
      ),
    };
    const next = applyEditToGraph(inBox, { kind: "addNodeFrom", source: "B" });
    expect(next.nodes.at(-1).parent).toBe("box");
  });

  it("relation commands", () => {
    expect(
      apply({ kind: "addEdge", source: "A", target: "Node3" }).edges.at(-1),
    ).toEqual({
      id: "Edge3",
      source: "A",
      target: "Node3",
      relation: "arrow",
      label: null,
    });
    expect(
      apply({ kind: "setEdgeLabel", edge: "Edge1", label: "x" }).edges[0].label,
    ).toBe("x");
    expect(
      apply({
        kind: "setEdgeEndpoints",
        edge: "Edge1",
        source: "B",
        target: "A",
      }).edges[0],
    ).toMatchObject({ source: "B", target: "A" });
    expect(
      apply({ kind: "setEdgeRelation", edge: "Edge1", relation: "open" })
        .edges[0].relation,
    ).toBe("open");
    expect(
      apply({ kind: "deleteEdge", edge: "Edge1" }).edges.map((e) => e.id),
    ).toEqual(["L_B_C_0"]);
  });

  it("class commands, with their cascades", () => {
    expect(nextClassName(graph.classDefs)).toBe("Class2");
    expect(apply({ kind: "addClass", name: "Class2" }).classDefs[1]).toEqual({
      name: "Class2",
      style: { fill: "#dbe9ff", stroke: "#838c99", color: "#0b2436" },
    });
    expect(
      apply({
        kind: "setClassStyle",
        name: "Warn",
        fill: "#336699",
        color: "#ffffff",
      }).classDefs[0].style,
    ).toEqual({
      fill: "#336699",
      stroke: "#1f3d5c",
      color: "#ffffff",
    });
    const renamed = apply({ kind: "renameClass", from: "Warn", to: "Alert" });
    expect(renamed.classDefs[0].name).toBe("Alert");
    expect(renamed.nodes.map((n) => n.className)).toEqual([
      "Alert",
      null,
      "Alert",
    ]);
    const deleted = apply({ kind: "deleteClass", name: "Warn" });
    expect(deleted.classDefs).toEqual([]);
    expect(deleted.nodes.map((n) => n.className)).toEqual([null, null, null]);
  });

  it("throws on an unknown command and never changes its input", () => {
    expect(() => apply({ kind: "paint" })).toThrow(
      "Unknown edit command: paint",
    );
    apply({ kind: "deleteNode", node: "A" });
    expect(graph.nodes).toHaveLength(3);
  });
});
