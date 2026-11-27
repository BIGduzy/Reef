import { applyEditToGraph } from "../applyEditToGraph";

/**
 * Order of the nodes and the subgraph each is in, to tell moves that change nothing apart
 *
 * @param {Object} graph Graph model
 * @returns {string}
 */
function placementKey(graph) {
  return graph.nodes.map((n) => `${n.id}@${n.parent ?? ""}`).join("|");
}

/**
 * Moves a drag of a node can lead to
 *
 * Into each other subgraph or to the top, as the last node there, and to each place among the
 * nodes next to it in its own subgraph or at the top. Moves that change nothing are left out.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} nodeId Node that is dragged
 * @returns {{kind: "moveNode", node: string, parent: string|null, before: string|null}[]}
 */
export function nodeMoves(graph, nodeId) {
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  const parent = node.parent ?? null;
  const move = (to, before) => ({
    kind: "moveNode",
    node: nodeId,
    parent: to,
    before,
  });

  const moves = [null, ...(graph.subgraphs ?? []).map((s) => s.id)]
    .filter((to) => to !== parent)
    .map((to) => move(to, null));
  const siblings = graph.nodes.filter(
    (n) => n.id !== nodeId && (n.parent ?? null) === parent,
  );
  moves.push(
    ...siblings.map((sibling) => move(parent, sibling.id)),
    move(parent, null),
  );

  const unchanged = placementKey(graph);
  const seen = new Set([unchanged]);
  return moves.filter((command) => {
    const key = placementKey(applyEditToGraph(graph, command));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Places a new step after a node can go: into each subgraph, or at the top
 *
 * @param {Object} graph Graph the step is added to
 * @param {string} source Node the step comes after
 * @param {string} id Id the new step gets
 * @returns {{kind: "addNodeFrom", source: string, id: string, parent: string|null}[]}
 */
export function newStepPlacements(graph, source, id) {
  return [null, ...(graph.subgraphs ?? []).map((s) => s.id)].map((parent) => ({
    kind: "addNodeFrom",
    source,
    id,
    parent,
  }));
}
