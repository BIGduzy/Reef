import { flowchartNodeRole } from "../../domain/flowchart/nodeTypes";
import { nodeBehaviorFor } from "../../domain/flowchart/nodeBehavior";

/**
 * Whether a node can get a node type, given the relations it has
 *
 * The type gives the node a role, such as Start or End, and the node's relations must fit the
 * limits of that role. A node with relations going in and out can't become a Terminator, and a
 * node with more than one relation going out can't become a Start.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} nodeId Node to check
 * @param {string} type Node type to give it
 * @returns {boolean}
 */
export function canSetNodeType(graph, nodeId, type) {
  const role = flowchartNodeRole(nodeId, type, graph.edges);
  const { maxOutgoing, maxIncoming } = nodeBehaviorFor(role);
  const outgoing = graph.edges.filter((e) => e.source === nodeId).length;
  const incoming = graph.edges.filter((e) => e.target === nodeId).length;
  return outgoing <= maxOutgoing && incoming <= maxIncoming;
}
