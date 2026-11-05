import { Graph, layout } from "@dagrejs/dagre";

// Class relations whose target is the parent or the whole. They rank upwards so the target is
// drawn above the source.
const UPWARD_RELATIONS = new Set([
  "inheritance",
  "realization",
  "composition",
  "aggregation",
]);

// How far a relation from a node to itself reaches past the node's right side, top and bottom.
const SELF_LOOP_REACH = 30;

/**
 * Route of a relation from a node to itself
 *
 * Dagre's own route for it goes through the node's side and can cut into the node next to it.
 * This route leaves through the bottom and enters through the top like every other relation,
 * going around the right side. Its points are control points for a basis curve.
 *
 * @param {Object} node Node as dagre lays it out, anchored at its center
 * @returns {Array<{x: number, y: number}>}
 */
function selfLoopPoints({ x, y, width, height }) {
  const top = y - height / 2;
  const bottom = y + height / 2;
  const outside = x + width / 2 + SELF_LOOP_REACH;
  return [
    { x, y: bottom },
    { x, y: bottom + SELF_LOOP_REACH },
    { x: outside, y: bottom + SELF_LOOP_REACH },
    { x: outside, y: top - SELF_LOOP_REACH },
    { x, y: top - SELF_LOOP_REACH },
    { x, y: top },
  ];
}

/**
 * Dagre edge label for a relation's label (if any)
 *
 * Passing the label's size makes dagre reserve room for it along the route and return where to
 * center it.
 *
 * @param {Object} edge Relation to label
 * @param {Map<string, Object>} labelSizes Size of each relation label, by relation id
 * @returns {Object}
 */
function edgeLabel(edge, labelSizes) {
  if (!edge.label) return {};
  return { label: edge.label, ...labelSizes.get(edge.id), labelpos: "c" };
}

/**
 * Layout engine that lays out a graph model top-down with dagre
 */
export const DagreAdapter = {
  /**
   * Lays out a graph model
   *
   * Nodes are anchored at their top-left corner. Each route starts and ends on the node boxes.
   *
   * @param {Object} graphModel Graph model to lay out
   * @param {Object} sizes Sizes to lay out
   * @param {Map<string, Object>} sizes.nodes Size of each node's box, by node id
   * @param {Map<string, Object>} sizes.labels Size of each relation label, by relation id
   * @returns {Object} Positioned model
   */
  layout(graphModel, sizes) {
    const graph = new Graph({ multigraph: true });
    graph.setGraph({ rankdir: "TB", nodesep: 60, ranksep: 80 });
    graph.setDefaultEdgeLabel(() => ({}));

    for (const node of graphModel.nodes) {
      graph.setNode(node.id, { ...sizes.nodes.get(node.id) });
    }
    const isUpward = (edge) => UPWARD_RELATIONS.has(edge.relation);
    const rankPair = (edge) =>
      isUpward(edge) ? [edge.target, edge.source] : [edge.source, edge.target];

    // Only the first edge between two nodes in the same direction is handed to dagre, and the
    // others reuse its route. Dagre offsets parallel edges apart, and with an odd number of them
    // one runs through a node's center, which makes dagre throw.
    const representative = new Map();
    for (const edge of graphModel.edges) {
      const [v, w] = rankPair(edge);
      const key = `${v}\u0000${w}`;
      if (representative.has(key)) continue;
      representative.set(key, edge);
      graph.setEdge(v, w, edgeLabel(edge, sizes.labels), edge.id);
    }

    layout(graph);

    // Upward edges were laid out from target to source, so their route is reversed.
    const route = (edge) => {
      if (edge.source === edge.target)
        return selfLoopPoints(graph.node(edge.source));
      const [v, w] = rankPair(edge);
      const repEdge = representative.get(`${v}\u0000${w}`);
      const points = graph.edge(v, w, repEdge.id).points;
      return isUpward(edge) ? points.toReversed() : points;
    };

    // Only the edge handed to dagre gets a label position. Edges that share its route get none, so
    // their labels don't stack on top of it.
    const labelPos = (edge) => {
      const [v, w] = rankPair(edge);
      const repEdge = representative.get(`${v}\u0000${w}`);
      if (repEdge !== edge) return null;
      // A self-loop's label (or where one would go) sits on its outer side.
      if (edge.source === edge.target) {
        const node = graph.node(edge.source);
        return { x: node.x + node.width / 2 + SELF_LOOP_REACH, y: node.y };
      }
      if (!edge.label) return null;
      const { x, y } = graph.edge(v, w, repEdge.id);
      return { x, y };
    };

    return {
      nodes: graphModel.nodes.map((node) => {
        const { x, y, width, height } = graph.node(node.id);
        return {
          id: node.id,
          x: x - width / 2,
          y: y - height / 2,
          width,
          height,
        };
      }),
      edges: graphModel.edges.map((edge) => ({
        id: edge.id,
        points: route(edge),
        labelPos: labelPos(edge),
      })),
      // Dagre's points are control points, not a finished path, so they're drawn as a basis curve.
      edgeCurve: "basis",
    };
  },
};
