import { NODE_TYPES } from "../flowchart/nodeTypes";

// How Mermaid writes each flowchart node type: its shape name, and the brackets around the label.
// The only place that knows Mermaid's node syntax.
const MERMAID_NODES = [
  [NODE_TYPES.Process, "squareRect", "[", "]"],
  [NODE_TYPES.Decision, "diamond", "{", "}"],
  [NODE_TYPES.Terminator, "stadium", "([", "])"],
  [NODE_TYPES.PredefinedProcess, "subroutine", "[[", "]]"],
  [NODE_TYPES.StoredData, "cylinder", "[(", ")]"],
  [NODE_TYPES.Data, "lean_right", "[/", "/]"],
  [NODE_TYPES.Preparation, "hexagon", "{{", "}}"],
  [NODE_TYPES.ManualOperation, "trapezoid", "[/", "\\]"],
  [NODE_TYPES.Connector, "circle", "((", "))"],
  [NODE_TYPES.Reserved0, "roundedRect", "(", ")"],
  [NODE_TYPES.Reserved1, "lean_left", "[\\", "\\]"],
  [NODE_TYPES.Reserved2, "inv_trapezoid", "[\\", "/]"],
  [NODE_TYPES.Reserved3, "odd", ">", "]"],
  [NODE_TYPES.Reserved4, "doublecircle", "(((", ")))"],
];

const TYPE_BY_SHAPE = new Map(
  MERMAID_NODES.map(([type, shape]) => [shape, type]),
);
const BRACKETS_BY_TYPE = new Map(
  MERMAID_NODES.map(([type, , open, close]) => [type, [open, close]]),
);

/**
 * Flowchart node type of a Mermaid shape
 *
 * A shape Mermaid adds later is read as a Process.
 *
 * @param {string} shape Mermaid shape of the node
 * @returns {string}
 */
export function nodeTypeOfShape(shape) {
  return TYPE_BY_SHAPE.get(shape) ?? NODE_TYPES.Process;
}

/**
 * Mermaid brackets around the label of a flowchart node type
 *
 * A type without brackets of its own is written as a Process.
 *
 * @param {string} type Node type of the node
 * @returns {[string, string]} Opening and closing bracket
 */
export function bracketsOfNodeType(type) {
  return BRACKETS_BY_TYPE.get(type) ?? BRACKETS_BY_TYPE.get(NODE_TYPES.Process);
}
