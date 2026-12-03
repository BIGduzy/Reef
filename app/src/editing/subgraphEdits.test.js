// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyEditToGraph } from "./applyEditToGraph";
import { subgraphMoves } from "./rules/nodeMoves";
import { nextSubgraphId } from "./subgraphEdits";

const node = (id, parent = null) => ({
  id,
  label: id,
  type: "Process",
  role: "Process",
  style: null,
  className: null,
  parent,
});
const subgraph = (id, parent = null) => ({
  id,
  label: id,
  parent,
  direction: null,
  style: null,
  className: null,
});
const edge = (source, target) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label: null,
});

// outer
//   a
//   inner
//     b
// c
const GRAPH = {
  nodes: [node("a", "outer"), node("b", "inner"), node("c")],
  subgraphs: [subgraph("outer"), subgraph("inner", "outer")],
  edges: [edge("a", "b"), edge("c", "outer"), edge("c", "a")],
  classDefs: [{ name: "warm", style: { fill: "#f96" } }],
};
const apply = (command, graph = GRAPH) => applyEditToGraph(graph, command);
const find = (graph, id) =>
  graph.nodes.find((n) => n.id === id) ??
  graph.subgraphs.find((s) => s.id === id);

describe("subgraph edits", () => {
  it("rename a subgraph, and an empty title shows its id", () => {
    expect(
      find(
        apply({ kind: "setSubgraphLabel", subgraph: "inner", label: " Core " }),
        "inner",
      ).label,
    ).toBe("Core");
    expect(
      find(
        apply({ kind: "setSubgraphLabel", subgraph: "inner", label: "  " }),
        "inner",
      ).label,
    ).toBe("inner");
  });

  it("set a subgraph's direction and class", () => {
    const graph = apply({
      kind: "setSubgraphDirection",
      subgraph: "outer",
      direction: "LR",
    });
    expect(find(graph, "outer").direction).toBe("LR");
    const styled = apply({
      kind: "setSubgraphClass",
      subgraph: "outer",
      className: "warm",
    });
    expect(find(styled, "outer").className).toBe("warm");
  });

  it("put a node in a new subgraph that takes its place", () => {
    const id = nextSubgraphId(GRAPH);
    expect(id).toBe("Group1");
    const graph = apply({ kind: "groupInSubgraph", item: "a", id, label: id });
    expect(find(graph, "a").parent).toBe("Group1");
    expect(find(graph, "Group1").parent).toBe("outer");
  });

  it("put a subgraph in a new subgraph", () => {
    const graph = apply({
      kind: "groupInSubgraph",
      item: "inner",
      id: "G",
      label: "G",
    });
    expect(find(graph, "inner").parent).toBe("G");
    expect(find(graph, "G").parent).toBe("outer");
  });

  it("move a subgraph with its content, but never into itself", () => {
    const out = apply({
      kind: "moveSubgraph",
      subgraph: "inner",
      parent: null,
    });
    expect(find(out, "inner").parent).toBe(null);
    expect(find(out, "b").parent).toBe("inner");
    expect(
      apply({ kind: "moveSubgraph", subgraph: "outer", parent: "inner" }),
    ).toBe(GRAPH);
  });

  it("ungroup a subgraph, which leaves its content where it was and takes its relations", () => {
    const graph = apply({ kind: "ungroupSubgraph", subgraph: "outer" });
    expect(graph.subgraphs.map((s) => [s.id, s.parent])).toEqual([
      ["inner", null],
    ]);
    expect(find(graph, "a").parent).toBe(null);
    expect(graph.edges.map((e) => e.id)).toEqual(["a-b", "c-a"]);
  });

  it("delete a subgraph with everything in it", () => {
    const graph = apply({ kind: "deleteSubgraph", subgraph: "outer" });
    expect(graph.subgraphs).toEqual([]);
    expect(graph.nodes.map((n) => n.id)).toEqual(["c"]);
    expect(graph.edges).toEqual([]);
  });
});

describe("subgraph moves", () => {
  it("go into every other subgraph or to the top, but not into themselves or where they are", () => {
    expect(subgraphMoves(GRAPH, "inner")).toEqual([
      { kind: "moveSubgraph", subgraph: "inner", parent: null },
    ]);
    expect(subgraphMoves(GRAPH, "outer")).toEqual([]);
    const flat = {
      ...GRAPH,
      subgraphs: [subgraph("outer"), subgraph("other")],
    };
    expect(subgraphMoves(flat, "outer")).toEqual([
      { kind: "moveSubgraph", subgraph: "outer", parent: "other" },
    ]);
  });
});
