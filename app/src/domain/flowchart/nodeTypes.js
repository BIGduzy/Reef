/**
 * Mermaid shape of each flowchart node type
 */
export const NODE_TYPES = {
  Process: "squareRect",
  Decision: "diamond",
  Terminator: "stadium",
};

/**
 * Flowchart node type of each Mermaid shape
 */
export const NODE_TYPE_BY_SHAPE = Object.fromEntries(
  Object.entries(NODE_TYPES).map(([type, shape]) => [shape, type]),
);

/**
 * Flowchart node type drawn with a Mermaid shape
 *
 * Shapes without a node type are read as a Process.
 *
 * @param {string} shape Mermaid shape of the node
 * @returns {string}
 */
export function nodeTypeForShape(shape) {
  return NODE_TYPE_BY_SHAPE[shape] ?? "Process";
}
