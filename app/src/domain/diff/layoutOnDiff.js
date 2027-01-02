import { drawnSizes } from "../geometry/drawnGeometry";
import { edgesByKey, REMOVED_EDGE_PREFIX } from "./graphDiff";

const movedEnd = (a, b) => a.source !== b.source || a.target !== b.target;

/** Graph to lay out for both panes, with a second route for each reconnected relationship
 * @param {Object} diff Visual difference, including the previous edges
 * @returns {Object} Graph with both routes, and the extra ids to omit from the incoming pane
 */
export function reviewRoutes(diff) {
  const edges = [...diff.graph.edges];
  const extra = new Set();
  for (const edge of diff.graph.edges) {
    const before = diff.before.edges.get(edge.id);
    if (!before || !movedEnd(before, edge)) continue;
    const id = REMOVED_EDGE_PREFIX + before.id;
    extra.add(id);
    edges.push({ ...before, id });
  }
  return { graph: { ...diff.graph, edges }, extra };
}

/**
 * Layout of the current graph taken from the layout of a diff, so both line up
 *
 * Each node keeps its own size and sits centered where the diff placed it. Each edge takes the
 * route of the edge the diff matched it with, and each subgraph its box.
 *
 * @param {Object} current Graph model the diff was made from
 * @param {Object} incoming Graph model the diff was made to
 * @param {Object} positioned Positional model of the diff's graph
 * @returns {Object|null} Positional model of the current graph, or null if the diff's layout
 * doesn't hold every item of it
 */
export function layoutOnDiff(current, incoming, positioned) {
  const boxes = new Map(positioned.nodes.map((box) => [box.id, box]));
  const routes = new Map(positioned.edges.map((route) => [route.id, route]));
  const sizes = drawnSizes(current).nodes;
  if (current.nodes.some((node) => !boxes.has(node.id))) return null;

  const nodes = current.nodes.map((node) => {
    const box = boxes.get(node.id);
    const { width, height } = sizes.get(node.id);
    return {
      id: node.id,
      x: box.x + (box.width - width) / 2,
      y: box.y + (box.height - height) / 2,
      width,
      height,
    };
  });

  const keys = edgesByKey(
    current.edges,
    incoming.edges,
    current.can?.stableIds || incoming.can?.stableIds,
  );
  const edges = [];
  for (const [key, edge] of keys.base) {
    const match = keys.incoming.get(key);
    const routeId =
      match && !movedEnd(edge, match)
        ? match.id
        : REMOVED_EDGE_PREFIX + edge.id;
    const route = routes.get(routeId);
    if (!route) return null;
    edges.push({ ...route, id: edge.id });
  }

  const subgraphIds = new Set((current.subgraphs ?? []).map((s) => s.id));
  return {
    ...positioned,
    nodes,
    edges,
    subgraphs: (positioned.subgraphs ?? []).filter((box) =>
      subgraphIds.has(box.id),
    ),
  };
}
