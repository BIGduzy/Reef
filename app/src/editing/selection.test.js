// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  selectionAfterEdgeDelete,
  selectionAfterNodeDelete,
} from "./selection";

const edge = (source, target) => ({
  id: `${source}-${target}`,
  source,
  target,
});

describe("selectionAfterNodeDelete", () => {
  const graph = {
    nodes: ["A", "B", "C", "D"].map((id) => ({ id })),
    edges: [edge("A", "B"), edge("B", "B"), edge("B", "C")],
  };

  it("selects the node before it in the flow", () => {
    expect(selectionAfterNodeDelete(graph, "B")).toEqual({
      kind: "node",
      id: "A",
    });
  });

  it("selects the node after it when nothing comes before it", () => {
    expect(selectionAfterNodeDelete(graph, "A")).toEqual({
      kind: "node",
      id: "B",
    });
  });

  it("selects nothing for a node without relations", () => {
    expect(selectionAfterNodeDelete(graph, "D")).toBe(null);
  });
});

describe("selectionAfterEdgeDelete", () => {
  it("selects the node the relation started at", () => {
    const graph = { nodes: [], edges: [edge("A", "B")] };
    expect(selectionAfterEdgeDelete(graph, "A-B")).toEqual({
      kind: "node",
      id: "A",
    });
  });
});
