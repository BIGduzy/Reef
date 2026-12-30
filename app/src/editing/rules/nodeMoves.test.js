// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyEditToGraph } from "../applyEditToGraph";
import { newStepPlacements, nodeMoves, subgraphChanges } from "./nodeMoves";

const node = (id, parent = null) => ({
  id,
  label: id,
  type: "Process",
  parent,
});
const graph = {
  nodes: [node("A"), node("B"), node("C", "box"), node("D", "box")],
  edges: [],
  subgraphs: [{ id: "box", label: "Box", parent: null }],
  classDefs: [],
};

describe("moveNode", () => {
  it("moves a node into a subgraph, after the last node there", () => {
    const moved = applyEditToGraph(graph, {
      kind: "moveNode",
      node: "A",
      parent: "box",
      before: null,
    });
    expect(moved.nodes.map((n) => `${n.id}@${n.parent ?? ""}`)).toEqual([
      "B@",
      "C@box",
      "D@box",
      "A@box",
    ]);
  });

  it("places a node before another one, and out of a subgraph", () => {
    const moved = applyEditToGraph(graph, {
      kind: "moveNode",
      node: "D",
      parent: null,
      before: "A",
    });
    expect(moved.nodes.map((n) => `${n.id}@${n.parent ?? ""}`)).toEqual([
      "D@",
      "A@",
      "B@",
      "C@box",
    ]);
  });

  it("ignores a subgraph that doesn't exist", () => {
    const command = {
      kind: "moveNode",
      node: "A",
      parent: "nope",
      before: null,
    };
    expect(applyEditToGraph(graph, command)).toBe(graph);
  });
});

describe("nodeMoves", () => {
  it("offers every other subgraph and every place among the node's neighbors, without moves that change nothing", () => {
    expect(nodeMoves(graph, "A")).toEqual([
      { kind: "moveNode", node: "A", parent: "box", before: null },
      { kind: "moveNode", node: "A", parent: null, before: null },
    ]);
    expect(nodeMoves(graph, "D")).toEqual([
      { kind: "moveNode", node: "D", parent: null, before: null },
      { kind: "moveNode", node: "D", parent: "box", before: "C" },
    ]);
  });
});

describe("newStepPlacements", () => {
  it("offers the top and every subgraph, and the new step goes where its placement says", () => {
    const placements = newStepPlacements(graph, {
      kind: "addNodeFrom",
      source: "C",
      id: "N",
    });
    expect(placements.map((p) => p.parent)).toEqual([null, "box"]);
    const atTop = applyEditToGraph(graph, placements[0]);
    expect(atTop.nodes.find((n) => n.id === "N").parent ?? null).toBe(null);
    const inBox = applyEditToGraph(graph, placements[1]);
    expect(inBox.nodes.find((n) => n.id === "N").parent).toBe("box");
  });
});

describe("moves of a node into another subgraph", () => {
  it("are one for each other subgraph and one for the top, without places next to other nodes", () => {
    const nested = {
      ...graph,
      subgraphs: [
        ...graph.subgraphs,
        { id: "inner", label: "Inner", parent: "box" },
      ],
    };
    const parents = (id) => subgraphChanges(nested, id).map((m) => m.parent);
    expect(parents("A").toSorted()).toEqual(["box", "inner"]);
    expect(parents("C")).toEqual(expect.arrayContaining([null, "inner"]));
    expect(parents("C")).not.toContain("box");
    // A subgraph can't go into itself or a subgraph inside it.
    expect(parents("box")).toEqual([]);
  });
});
