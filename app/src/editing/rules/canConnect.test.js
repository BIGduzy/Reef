// @vitest-environment node
import { describe, expect, it } from "vitest";
import { canAddNodeFrom, canConnect, canTakeEdge } from "./canConnect";

const node = (id, role) => ({ id, role });
const graph = {
  nodes: [
    node("S", "Start"),
    node("P", "Process"),
    node("Q", "Process"),
    node("E", "End"),
  ],
  edges: [
    { id: "e1", source: "S", target: "P" },
    { id: "e2", source: "P", target: "E" },
  ],
};

describe("canConnect", () => {
  it("refuses a second relation in the same direction, allows the reverse", () => {
    expect(canConnect(graph, "S", "P")).toBe(false);
    expect(canConnect(graph, "Q", "P")).toBe(true);
  });

  it("applies the Start and End limits", () => {
    expect(canTakeEdge(graph, "S", "outgoing")).toBe(false);
    expect(canConnect(graph, "Q", "S")).toBe(false);
    expect(canConnect(graph, "E", "Q")).toBe(false);
  });

  it("lets an End node take any number of incoming relations", () => {
    expect(canConnect(graph, "Q", "E")).toBe(true);
  });

  it("refuses the start node itself until the pointer has left it, or for a moved end", () => {
    expect(canConnect(graph, "Q", "Q")).toBe(false);
    expect(canConnect(graph, "Q", "Q", { hasLeftOrigin: true })).toBe(true);
    expect(canConnect(graph, "P", "P", { movingEdgeId: "e1" })).toBe(true);
  });

  it("doesn't count the relation being moved", () => {
    expect(canConnect(graph, "S", "P", { movingEdgeId: "e1" })).toBe(true);
    expect(canConnect(graph, "Q", "E", { movingEdgeId: "e2" })).toBe(true);
  });

  it("lets a Terminator without relations become a Start or an End", () => {
    const terminator = (id, role) => ({ id, role, type: "Terminator" });
    const flow = {
      nodes: [
        terminator("S", "Start"),
        node("P", "Process"),
        terminator("E", "End"),
        terminator("L", "Start"),
      ],
      edges: [
        { id: "e1", source: "S", target: "P" },
        { id: "e2", source: "P", target: "E" },
      ],
    };
    expect(canConnect(flow, "P", "L")).toBe(true);
    expect(canConnect(flow, "L", "P")).toBe(true);
    expect(canConnect(flow, "P", "S")).toBe(false);
    expect(canConnect(flow, "E", "P")).toBe(false);
    expect(canConnect(flow, "S", "L")).toBe(false);
    expect(canConnect(flow, "L", "E")).toBe(true);
  });

  it("a new step can follow any node with room for another outgoing relation", () => {
    expect(canAddNodeFrom(graph, "P")).toBe(true);
    expect(canAddNodeFrom(graph, "S")).toBe(false);
    expect(canAddNodeFrom(graph, "E")).toBe(false);
  });
});
