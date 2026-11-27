/**
 * Node to select after a node is deleted
 *
 * The node before it in the flow, where its first incoming relation starts. Without one, the node
 * after it, where its first outgoing relation ends.
 *
 * @param {Object} graph Graph the node is deleted from, before the delete
 * @param {string} nodeId Node that is deleted
 * @returns {{kind: "node", id: string}|null} Node to select, or null when it has no neighbors
 */
export function selectionAfterNodeDelete(graph, nodeId) {
  const previous = graph.edges.find(
    (e) => e.target === nodeId && e.source !== nodeId,
  )?.source;
  const next = graph.edges.find(
    (e) => e.source === nodeId && e.target !== nodeId,
  )?.target;
  const id = previous ?? next;
  return id ? { kind: "node", id } : null;
}

/**
 * Node to select after a relation is deleted: the node it started at
 *
 * @param {Object} graph Graph the relation is deleted from, before the delete
 * @param {string} edgeId Relation that is deleted
 * @returns {{kind: "node", id: string}|null}
 */
export function selectionAfterEdgeDelete(graph, edgeId) {
  const source = graph.edges.find((e) => e.id === edgeId)?.source;
  return source ? { kind: "node", id: source } : null;
}
