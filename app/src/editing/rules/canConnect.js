import { isTiedToClass } from "../../domain/classDiagram";
import { isMindmapNode } from "../../domain/mindmap";
import { nodeBehaviorFor } from "../../domain/flowchart/nodeBehavior";
import { NODE_TYPES } from "../../domain/flowchart/nodeTypes";
import { canSetNodeType } from "./canSetNodeType";

/**
 * Whether a node can take one more relation in a direction
 *
 * The node's role limits how many relations can go out of it and into it. A Terminator without
 * relations takes one either way, as it becomes a Start or an End. A note takes no relations, it is
 * only tied to its class.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} nodeId Node to check
 * @param {"outgoing" | "incoming"} direction Direction of the new relation
 * @returns {boolean}
 */
export function canTakeEdge(graph, nodeId, direction) {
  if (graph.can?.connect === false) return false;
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (node?.readOnly && direction === "outgoing") return false;
  if (isTiedToClass(node)) return false;
  // A node of a mindmap hangs from one branch, so it only takes new branches below it.
  if (isMindmapNode(node)) return direction === "outgoing";
  // A Terminator is a Start or an End by its relations, so it takes the role the new relation
  // gives it. One without relations becomes either.
  if (node?.type === NODE_TYPES.Terminator) {
    const added =
      direction === "outgoing"
        ? { source: nodeId, target: null }
        : { source: null, target: nodeId };
    const withAdded = { ...graph, edges: [...graph.edges, added] };
    return canSetNodeType(withAdded, nodeId, node.type);
  }
  const { maxOutgoing, maxIncoming } = nodeBehaviorFor(node?.role);
  const limit = direction === "outgoing" ? maxOutgoing : maxIncoming;
  const edgeEnd = direction === "outgoing" ? "source" : "target";
  const current = graph.edges.filter((e) => e[edgeEnd] === nodeId).length;
  return current < limit;
}

/**
 * Graph without a relation
 *
 * Leaves out the relation whose end is being moved, so it doesn't count against the rules. Without
 * this, dropping the end back where it was would be refused.
 *
 * @param {Object} graph Graph to leave the relation out of
 * @param {string} [edgeId] Relation to leave out (if any)
 * @returns {Object} The graph without that relation
 */
export function withoutEdge(graph, edgeId) {
  if (!edgeId) return graph;
  return { ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) };
}

/**
 * Whether a relation from a source node to a target node is allowed
 *
 * Covers a new relation and moving an end of an existing one. A second relation in the same
 * direction between the same two nodes is refused, except in a dynamic C4 diagram, where each is a
 * step of its own. Both nodes need room for one more relation.
 * The whole node is a drop target, so a relation from a node to itself is only allowed once the
 * pointer has left the node and come back, or when an end is moved.
 *
 * @param {Object} graph Graph to connect in
 * @param {string} source Node the relation starts at
 * @param {string} target Node the relation ends at
 * @param {Object} [options]
 * @param {string} [options.movingEdgeId] Relation whose end is being moved (if any)
 * @param {boolean} [options.hasLeftOrigin] Whether the pointer has left the node the drag started from
 * @returns {boolean}
 */
export function canConnect(
  graph,
  source,
  target,
  { movingEdgeId = null, hasLeftOrigin = false } = {},
) {
  const model = withoutEdge(graph, movingEdgeId);
  return (
    (source !== target || !!movingEdgeId || hasLeftOrigin) &&
    (graph.can?.parallel ||
      graph.c4Kind === "C4Dynamic" ||
      !model.edges.some((e) => e.source === source && e.target === target)) &&
    canTakeEdge(model, source, "outgoing") &&
    canTakeEdge(model, target, "incoming")
  );
}

/**
 * Whether a new step can be added after a node
 *
 * The node needs room for one more outgoing relation.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} source Node to add the step after
 * @returns {boolean}
 */
export function canAddNodeFrom(graph, source) {
  return graph.can?.add !== false && canTakeEdge(graph, source, "outgoing");
}
