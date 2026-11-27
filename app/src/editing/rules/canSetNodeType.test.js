// @vitest-environment node
import { describe, expect, it } from "vitest";
import { canSetNodeType } from "./canSetNodeType";

const node = (id) => ({ id });
const edge = (source, target) => ({
  id: `${source}-${target}`,
  source,
  target,
});
const graph = {
  nodes: ["S", "P", "Q", "R", "E"].map(node),
  edges: [edge("S", "P"), edge("P", "Q"), edge("Q", "E"), edge("Q", "R")],
};

describe("canSetNodeType", () => {
  it("refuses a Terminator for a node with relations going in and out", () => {
    expect(canSetNodeType(graph, "P", "Terminator")).toBe(false);
  });

  it("refuses a Terminator for a node with more than one relation going out", () => {
    const fork = { ...graph, edges: [edge("A", "B"), edge("A", "C")] };
    expect(canSetNodeType(fork, "A", "Terminator")).toBe(false);
  });

  it("allows a Terminator that becomes a fitting Start or End", () => {
    expect(canSetNodeType(graph, "S", "Terminator")).toBe(true);
    expect(canSetNodeType(graph, "E", "Terminator")).toBe(true);
    expect(canSetNodeType(graph, "R", "Terminator")).toBe(true);
  });

  it("allows every type without limits for any node", () => {
    expect(canSetNodeType(graph, "P", "Decision")).toBe(true);
    expect(canSetNodeType(graph, "Q", "Process")).toBe(true);
  });
});
