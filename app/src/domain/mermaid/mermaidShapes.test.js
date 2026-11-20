// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NODE_TYPES } from "../flowchart/nodeTypes";
import { bracketsOfNodeType, nodeTypeOfShape } from "./mermaidShapes";

// Every node shape Mermaid's flowchart parser reads.
const MERMAID_SHAPES = [
  "squareRect",
  "diamond",
  "stadium",
  "subroutine",
  "cylinder",
  "lean_right",
  "hexagon",
  "trapezoid",
  "circle",
  "roundedRect",
  "lean_left",
  "inv_trapezoid",
  "odd",
  "doublecircle",
];

describe("Mermaid node shapes", () => {
  it("each shape is its own node type, so a file is written back as it was", () => {
    const types = MERMAID_SHAPES.map(nodeTypeOfShape);
    expect(new Set(types).size).toBe(MERMAID_SHAPES.length);
    expect(types.toSorted()).toEqual(Object.values(NODE_TYPES).toSorted());
  });

  it("an unknown shape is read as a Process, and an unknown type written as one", () => {
    expect(nodeTypeOfShape("someNewShape")).toBe(NODE_TYPES.Process);
    expect(bracketsOfNodeType("Class")).toEqual(["[", "]"]);
  });
});
