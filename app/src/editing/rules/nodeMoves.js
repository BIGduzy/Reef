import { isTiedToClass } from "../../domain/classDiagram";
import { branchIds, isMindmapNode, mindmapTree } from "../../domain/mindmap";
import { applyEditToGraph } from "../applyEditToGraph";
import { isSubgraph, subgraphsWithin } from "../subgraphEdits";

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
 * A node of a mindmap moves with its branch, see branchMoves, and a subgraph with its content, see
 * subgraphMoves.
 *
 * Into each other subgraph or to the top, as the last node there, and to each place among the
 * nodes next to it in its own subgraph or at the top. Moves that change nothing are left out.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} nodeId Node that is dragged
 * @returns {{kind: "moveNode", node: string, parent: string|null, before: string|null}[]}
 */
export function nodeMoves(graph, nodeId) {
  if (isSubgraph(graph, nodeId)) return subgraphMoves(graph, nodeId);
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (isMindmapNode(node)) return branchMoves(graph, nodeId);
  // A note stays outside namespaces, and its place among the nodes doesn't show.
  if (!node || isTiedToClass(node)) return [];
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
 * Moves of a dragged node or subgraph into each other subgraph, or to the top
 *
 * Its place among the nodes next to it stays out of these moves.
 *
 * @param {Object} graph Graph the node is in
 * @param {string} id Node or subgraph that is dragged
 * @returns {{kind: string, parent: string|null}[]}
 */
export function subgraphChanges(graph, id) {
  const item = [...graph.nodes, ...(graph.subgraphs ?? [])].find(
    (i) => i.id === id,
  );
  const parent = item?.parent ?? null;
  return nodeMoves(graph, id).filter((move) => move.parent !== parent);
}

/**
 * Places a new step after a node can go: into each subgraph, or at the top
 *
 * A new node of a mindmap goes under its source, at each place among the source's children.
 *
 * @param {Object} graph Graph the step is added to
 * @param {Object} step Command that adds the step
 * @returns {Object[]} The command once for each place, with the subgraph as its `parent`
 */
export function newStepPlacements(graph, step) {
  const source = graph.nodes.find((n) => n.id === step.source);
  if (isMindmapNode(source))
    return Array.from(
      { length: mindmapTree(graph).childrenOf(step.source).length + 1 },
      (_, index) => ({ ...step, index }),
    );
  return [null, ...(graph.subgraphs ?? []).map((s) => s.id)].map((parent) => ({
    ...step,
    parent,
  }));
}

/**
 * Moves a drag of a node of a mindmap can lead to
 *
 * The node moves with everything below it, under any node outside its branch other than its
 * parent, at each place among that node's children. It doesn't move among its siblings, because
 * the layout of such a swap moves the siblings it is dragged towards out from under the pointer.
 * The root doesn't move.
 *
 * @param {Object} graph Graph model of the mindmap
 * @param {string} nodeId Node that is dragged
 * @returns {{kind: "moveBranch", node: string, parent: string, index: number}[]}
 */
export function branchMoves(graph, nodeId) {
  const tree = mindmapTree(graph);
  if (tree.root === nodeId || !tree.parentOf.has(nodeId)) return [];
  const branch = new Set(branchIds(graph, nodeId));
  const parent = tree.parentOf.get(nodeId);
  return graph.nodes
    .filter((n) => !branch.has(n.id) && n.id !== parent)
    .flatMap((n) => {
      const children = tree.childrenOf(n.id);
      return Array.from(
        { length: children.length + 1 },
        (_, index) => index,
      ).map((index) => ({
        kind: "moveBranch",
        node: nodeId,
        parent: n.id,
        index,
      }));
    });
}

/**
 * Moves a drag of a subgraph can lead to
 *
 * The subgraph moves with its content into each other subgraph, or to the top, but not into
 * itself, a subgraph inside it or the subgraph it is in already.
 *
 * @param {Object} graph Graph model
 * @param {string} subgraphId Subgraph that is dragged
 * @returns {{kind: "moveSubgraph", subgraph: string, parent: string|null}[]}
 */
export function subgraphMoves(graph, subgraphId) {
  const subgraph = graph.subgraphs.find((s) => s.id === subgraphId);
  const within = subgraphsWithin(graph, subgraphId);
  return [null, ...graph.subgraphs.map((s) => s.id)]
    .filter((parent) => !within.has(parent))
    .filter((parent) => parent !== (subgraph.parent ?? null))
    .map((parent) => ({ kind: "moveSubgraph", subgraph: subgraphId, parent }));
}
