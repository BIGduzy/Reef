/**
 * Flowchart node types, by name
 *
 * Named after ISO 5807 flowchart symbols. Mermaid shapes without a standard meaning get a Reserved
 * type, so they're kept as written until they get one.
 */
export const NODE_TYPES = {
  Process: "Process",
  Decision: "Decision",
  Terminator: "Terminator",
  PredefinedProcess: "PredefinedProcess",
  StoredData: "StoredData",
  Data: "Data",
  Preparation: "Preparation",
  ManualOperation: "ManualOperation",
  Connector: "Connector",
  Reserved0: "Reserved0",
  Reserved1: "Reserved1",
  Reserved2: "Reserved2",
  Reserved3: "Reserved3",
  Reserved4: "Reserved4",
};

// Node types the node inspector offers to pick.
export const PICKABLE_NODE_TYPES = [
  NODE_TYPES.Process,
  NODE_TYPES.Decision,
  NODE_TYPES.Terminator,
];

/**
 * Role of a flowchart node, which its connection rules depend on
 *
 * A Decision is a Decision. A Terminator with an incoming relation is an End, otherwise a Start.
 * Every other node type is a Process.
 *
 * @param {string} nodeId Id of the node
 * @param {string} type Node type of the node
 * @param {Object[]} edges Edges of the graph model
 * @returns {string} Start, End, Process or Decision
 */
export function flowchartNodeRole(nodeId, type, edges) {
  if (type === NODE_TYPES.Decision) return "Decision";
  if (type !== NODE_TYPES.Terminator) return "Process";
  return edges.some((e) => e.target === nodeId) ? "End" : "Start";
}
