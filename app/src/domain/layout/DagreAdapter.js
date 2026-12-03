import { Graph, layout } from "@dagrejs/dagre";

// Dagre's rank direction for each direction a diagram can flow in. A diagram without one flows
// top down.
const RANK_DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

// How far a relation from a node to itself reaches past the node's right side, top and bottom.
const SELF_LOOP_REACH = 30;

// Room at the top of a subgraph for its title. Dagre doesn't reserve any.
const SUBGRAPH_TITLE_HEIGHT = 28;

// Size of a subgraph without nodes or subgraphs in it.
const EMPTY_SUBGRAPH_SIZE = { width: 160, height: 56 };

// Room between a subgraph's box and the nodes and subgraphs in it.
const SUBGRAPH_PADDING = 20;

/**
 * Boxes around subgraphs, fitted to what is in them
 *
 * Dagre's own box for a subgraph also spans the room its relations pass through, so each box is
 * fitted to the nodes and nested subgraphs in it instead, with room for the title. Nested
 * subgraphs are fitted first.
 *
 * @param {Object[]} subgraphs Subgraphs of the graph model
 * @param {Object[]} nodeBoxes Laid out nodes, anchored at their top-left corner
 * @param {(id: string) => Object} dagreBox Dagre's box for a subgraph, anchored at its center
 * @returns {Object[]} Subgraph boxes, anchored at their top-left corner, in the order of subgraphs
 */
function fitSubgraphBoxes(subgraphs, nodeBoxes, dagreBox) {
  const boxes = new Map();
  const depth = (subgraph) => {
    const parent = subgraphs.find((s) => s.id === subgraph.parent);
    return parent ? 1 + depth(parent) : 0;
  };
  const deepestFirst = [...subgraphs].sort((a, b) => depth(b) - depth(a));
  for (const subgraph of deepestFirst) {
    const members = [
      ...nodeBoxes.filter((box) => box.parent === subgraph.id),
      ...subgraphs
        .filter((s) => s.parent === subgraph.id)
        .map((s) => boxes.get(s.id)),
    ];
    if (members.length === 0) {
      const { x, y, width, height } = dagreBox(subgraph.id);
      boxes.set(subgraph.id, {
        id: subgraph.id,
        x: x - width / 2,
        y: y - height / 2 - SUBGRAPH_TITLE_HEIGHT,
        width,
        height: height + SUBGRAPH_TITLE_HEIGHT,
      });
      continue;
    }
    const left = Math.min(...members.map((m) => m.x)) - SUBGRAPH_PADDING;
    const top =
      Math.min(...members.map((m) => m.y)) -
      SUBGRAPH_PADDING -
      SUBGRAPH_TITLE_HEIGHT;
    const right =
      Math.max(...members.map((m) => m.x + m.width)) + SUBGRAPH_PADDING;
    const bottom =
      Math.max(...members.map((m) => m.y + m.height)) + SUBGRAPH_PADDING;
    boxes.set(subgraph.id, {
      id: subgraph.id,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  }
  return subgraphs.map((subgraph) => boxes.get(subgraph.id));
}

/**
 * Center of a box as dagre lays it out
 *
 * @param {Object} box Box anchored at its center
 * @returns {{x: number, y: number}}
 */
const centerOf = ({ x, y }) => ({ x, y });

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
   * Nodes and subgraphs are anchored at their top-left corner. Each route starts and ends on the
   * node boxes. A relation to or from a subgraph runs straight between the box centers.
   *
   * @param {Object} graphModel Graph model to lay out
   * @param {Object} sizes Sizes to lay out
   * @param {Map<string, Object>} sizes.nodes Size of each node's box, by node id
   * @param {Map<string, Object>} sizes.labels Size of each relation label, by relation id
   * @returns {Object} Positioned model
   */
  layout(graphModel, sizes) {
    const graph = new Graph({ multigraph: true, compound: true });
    graph.setGraph({
      rankdir: RANK_DIRECTIONS[graphModel.direction] ?? "TB",
      nodesep: 60,
      ranksep: 80,
    });
    graph.setDefaultEdgeLabel(() => ({}));

    const subgraphs = graphModel.subgraphs ?? [];
    const subgraphIds = new Set(subgraphs.map((subgraph) => subgraph.id));
    const hasContent = new Set(
      [...graphModel.nodes, ...subgraphs].map((item) => item.parent),
    );
    for (const subgraph of subgraphs) {
      graph.setNode(
        subgraph.id,
        hasContent.has(subgraph.id) ? {} : { ...EMPTY_SUBGRAPH_SIZE },
      );
    }
    for (const subgraph of subgraphs) {
      if (subgraph.parent) graph.setParent(subgraph.id, subgraph.parent);
    }
    for (const node of graphModel.nodes) {
      graph.setNode(node.id, { ...sizes.nodes.get(node.id) });
      if (node.parent) graph.setParent(node.id, node.parent);
    }
    const touchesSubgraph = (edge) =>
      subgraphIds.has(edge.source) || subgraphIds.has(edge.target);
    // An edge ranks from the end its text writes first, so a relation written with its target first
    // ranks upwards and its target is drawn before its source.
    const isUpward = (edge) => edge.markerFirst === true;
    const rankPair = (edge) =>
      isUpward(edge) ? [edge.target, edge.source] : [edge.source, edge.target];

    // Only the first edge between two nodes in the same direction is handed to dagre, and the
    // others reuse its route. Dagre offsets parallel edges apart, and with an odd number of them
    // one runs through a node's center, which makes dagre throw.
    const representative = new Map();
    for (const edge of graphModel.edges) {
      if (touchesSubgraph(edge)) continue;
      const [v, w] = rankPair(edge);
      const key = `${v}\u0000${w}`;
      if (representative.has(key)) continue;
      representative.set(key, edge);
      graph.setEdge(v, w, edgeLabel(edge, sizes.labels), edge.id);
    }

    layout(graph);

    // Upward edges were laid out from target to source, so their route is reversed.
    const route = (edge) => {
      if (touchesSubgraph(edge))
        return [
          centerOf(graph.node(edge.source)),
          centerOf(graph.node(edge.target)),
        ];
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
      if (touchesSubgraph(edge)) return null;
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

    // Box of a laid out node, anchored at its top-left corner.
    const nodeBox = (id) => {
      const { x, y, width, height } = graph.node(id);
      return { id, x: x - width / 2, y: y - height / 2, width, height };
    };

    return {
      nodes: graphModel.nodes.map((node) => nodeBox(node.id)),
      subgraphs: fitSubgraphBoxes(
        subgraphs,
        graphModel.nodes.map((node) => ({
          ...nodeBox(node.id),
          parent: node.parent,
        })),
        (id) => graph.node(id),
      ),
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
