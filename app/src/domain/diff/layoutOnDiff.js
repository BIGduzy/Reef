import { drawnSizes } from "../geometry/drawnGeometry";
import { edgesByKey, REMOVED_EDGE_PREFIX } from "./graphDiff";

/**
 * Layout of the current graph taken from the layout of a diff, so both line up
 *
 * Each node keeps its own size and sits centered where the diff placed it. Each edge takes the
 * route of the edge with the same ends in the diff, and each subgraph its box.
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

  const incomingByKey = edgesByKey(incoming.edges);
  const edges = [];
  for (const [key, edge] of edgesByKey(current.edges)) {
    const routeId = incomingByKey.has(key)
      ? incomingByKey.get(key).id
      : `${REMOVED_EDGE_PREFIX}${edge.id}`;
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
