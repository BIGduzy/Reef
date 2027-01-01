// TALA's name of each direction a graph can flow in.
const DIRECTIONS = { TB: "down", BT: "up", LR: "right", RL: "left" };

// Size of a subgraph without nodes or subgraphs in it, and the room in it below its title.
const EMPTY_SUBGRAPH_SIZE = { width: 160, height: 56 };
const EMPTY_SUBGRAPH_ROOM = 28;

// Labels are sized with room to spare. TALA places a label next to its line, where that room would
// show as a gap, so it gets about the width a label is drawn with.
const LABEL_FIT = 0.7;
const LABEL_PADDING = 12;

/**
 * Size of a relation's label as it is drawn
 *
 * @param {{width: number, height: number}|undefined} size Size to lay out (if any)
 * @returns {{width: number, height: number}|undefined}
 */
function drawnLabel(size) {
  return size && { ...size, width: size.width * LABEL_FIT + LABEL_PADDING };
}

/**
 * Graph as TALA takes it, see Request in tala/layout.go
 *
 * @param {Object} graph Graph to lay out, see layOut
 * @returns {Object}
 */
function talaGraph(graph) {
  return {
    direction: DIRECTIONS[graph.direction],
    nodes: graph.nodes.map(({ parent, ...node }) => ({
      ...node,
      parent: parent ?? undefined,
    })),
    groups: graph.subgraphs.map(({ id, parent, direction, title }) => ({
      id,
      parent: parent ?? undefined,
      direction: DIRECTIONS[direction],
      title,
      width: EMPTY_SUBGRAPH_SIZE.width,
      height: Math.max(
        EMPTY_SUBGRAPH_SIZE.height,
        title.height + EMPTY_SUBGRAPH_ROOM,
      ),
    })),
    edges: graph.edges.map((edge) => ({
      ...edge,
      label: drawnLabel(edge.label),
    })),
  };
}

/**
 * Layout engine that lays out a graph with TALA
 *
 * TALA runs as a program outside the browser. It takes longer than dagre, places nodes more
 * compactly and draws relations as lines with right angles. It keeps relations and labels clear of
 * everything else by itself and packs what has no relations, so it doesn't follow the number of
 * items in a row a graph asks for.
 */
export const TalaAdapter = {
  name: "tala",
  label: "TALA",
  // A layout takes too long to try every place a dragged node can go.
  previewsMoves: false,

  /**
   * Lays out a graph
   *
   * Each route starts and ends on the outline of its nodes.
   *
   * @param {Object} graph Graph to lay out, see layOut
   * @param {Object} programs
   * @param {(graph: Object) => Promise<Object>} programs.run Runs TALA on a graph and returns it
   * laid out, see tala/layout.go for both
   * @returns {Promise<Object>} Positioned model
   */
  async layout(graph, { run }) {
    const { nodes, groups, edges } = await run(talaGraph(graph));
    return { nodes, subgraphs: groups, edges, edgeCurve: "orthogonal" };
  },
};
