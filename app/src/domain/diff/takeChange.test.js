// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  diffGraphs,
  EMPTY_GRAPH,
  isOwnChange,
  reverseChange,
  takeChange,
} from "./index";

const node = (id, fields = {}) => ({
  id,
  label: id,
  type: "Process",
  className: null,
  parent: null,
  style: null,
  ...fields,
});
const edge = (id, source, target, fields = {}) => ({
  id,
  source,
  target,
  relation: "arrow",
  label: null,
  ...fields,
});
const graph = (fields) => ({ ...EMPTY_GRAPH, ...fields });

describe("taking one change into the current graph", () => {
  const current = graph({
    nodes: [node("A"), node("B"), node("C")],
    edges: [edge("e1", "A", "B"), edge("e2", "B", "C")],
  });
  const incoming = graph({
    nodes: [
      node("A"),
      node("B", { type: "Decision" }),
      node("D", { parent: "g", className: "hot" }),
    ],
    edges: [edge("x1", "A", "B", { relation: "dotted" }), edge("x2", "B", "D")],
    subgraphs: [{ id: "g", label: "Group", parent: null }],
    classDefs: [{ name: "hot", style: {} }],
  });

  it("an added node comes with its subgraph and class", () => {
    const result = takeChange(current, incoming, { kind: "node", id: "D" });
    expect(result.nodes.map((n) => n.id)).toEqual(["A", "B", "C", "D"]);
    expect(result.subgraphs.map((s) => s.id)).toEqual(["g"]);
    expect(result.classDefs.map((c) => c.name)).toEqual(["hot"]);
  });

  it("a removed node goes with its edges", () => {
    const result = takeChange(current, incoming, { kind: "node", id: "C" });
    expect(result.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(result.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("a changed node and a changed edge are copied over", () => {
    let result = takeChange(current, incoming, { kind: "node", id: "B" });
    result = takeChange(result, incoming, { kind: "edge", id: "x1" });
    expect(result.nodes.find((n) => n.id === "B").type).toBe("Decision");
    expect(result.edges.find((e) => e.id === "e1").relation).toBe("dotted");
  });

  it("an added edge comes with the node it needs, and a removed edge goes by its id in the diff", () => {
    let result = takeChange(current, incoming, { kind: "edge", id: "x2" });
    expect(result.nodes.map((n) => n.id)).toContain("D");
    result = takeChange(result, incoming, { kind: "edge", id: "removed:e2" });
    expect(result.edges.map((e) => e.id)).toEqual(["e1", "x2"]);
  });

  it("a class change is taken on its own, and a removed class leaves its nodes without it", () => {
    const withClass = graph({
      nodes: [node("A", { className: "hot" })],
      classDefs: [{ name: "hot", style: { fill: "#f00" } }],
    });
    const restyled = graph({
      nodes: [node("A", { className: "hot" })],
      classDefs: [{ name: "hot", style: { fill: "#00f" } }],
    });
    expect(
      takeChange(withClass, restyled, { kind: "classDef", id: "hot" })
        .classDefs[0].style.fill,
    ).toBe("#00f");
    const removed = takeChange(withClass, graph({ nodes: [node("A")] }), {
      kind: "classDef",
      id: "hot",
    });
    expect(removed.classDefs).toEqual([]);
    expect(removed.nodes[0].className).toBe(null);
  });

  it("an added node brings its edges to the nodes the graph has", () => {
    const result = takeChange(current, incoming, { kind: "node", id: "D" });
    expect(result.edges.map((e) => e.id)).toEqual(["e1", "e2", "x2"]);
  });

  it("an edge that comes or goes with one of its nodes isn't accepted on its own", () => {
    const diff = diffGraphs(current, incoming);
    expect(isOwnChange(diff, { kind: "edge", id: "x2" })).toBe(false);
    expect(isOwnChange(diff, { kind: "edge", id: "removed:e2" })).toBe(false);
    expect(isOwnChange(diff, { kind: "edge", id: "x1" })).toBe(true);
    expect(isOwnChange(diff, { kind: "node", id: "D" })).toBe(true);
  });

  it("taking every own change leaves nothing to review", () => {
    const diff = diffGraphs(current, incoming);
    let result = current;
    for (const [kind, key] of [
      ["node", "nodes"],
      ["edge", "edges"],
      ["subgraph", "subgraphs"],
      ["classDef", "classDefs"],
    ]) {
      for (const id of diff.marks[key].keys()) {
        if (isOwnChange(diff, { kind, id }))
          result = takeChange(result, incoming, { kind, id });
      }
    }
    const left = diffGraphs(result, incoming).marks;
    expect(Object.values(left).every((m) => m.size === 0)).toBe(true);
  });

  it("taking every change leaves nothing to review", () => {
    const { marks, graph: merged } = diffGraphs(current, incoming);
    let result = current;
    for (const [kind, key] of [
      ["node", "nodes"],
      ["edge", "edges"],
      ["subgraph", "subgraphs"],
    ]) {
      for (const id of marks[key].keys()) {
        if (merged[key].some((item) => item.id === id))
          result = takeChange(result, incoming, { kind, id });
      }
    }
    const left = diffGraphs(result, incoming).marks;
    expect(Object.values(left).every((m) => m.size === 0)).toBe(true);
  });
});

describe("rejecting changes in the incoming graph", () => {
  const base = graph({
    nodes: [node("A"), node("B"), node("C")],
    edges: [
      edge("first", "A", "B"),
      edge("second", "A", "B", {
        label: "retry",
        sourceMultiplicity: "1",
        targetMultiplicity: "*",
      }),
      edge("third", "B", "C"),
    ],
  });
  const incoming = graph({
    nodes: base.nodes,
    edges: [
      edge("new1", "A", "B"),
      edge("new2", "A", "B", {
        label: "stop",
        sourceMultiplicity: "2",
        sourceRelation: "aggregation",
      }),
      edge("new3", "C", "A"),
    ],
  });
  it("restores the right parallel relation, its markers and multiplicities", () => {
    const diff = diffGraphs(base, incoming);
    const change = reverseChange(diff, { kind: "edge", id: "new2" });
    const result = takeChange(incoming, base, change);
    expect(result.edges).toEqual([
      incoming.edges[0],
      { ...base.edges[1], id: "new2" },
      incoming.edges[2],
    ]);
  });

  it("drops an added relation and restores a removed one", () => {
    const diff = diffGraphs(base, incoming);
    const drop = reverseChange(diff, { kind: "edge", id: "new3" });
    const restore = reverseChange(diff, { kind: "edge", id: "removed:third" });
    const result = takeChange(takeChange(incoming, base, drop), base, restore);
    expect(result.edges).toEqual([
      ...incoming.edges.slice(0, 2),
      base.edges[2],
    ]);
  });
});
