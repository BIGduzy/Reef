import { NODE_TYPES } from "../flowchart/nodeTypes";
import { STATE_NODE_TYPES } from "../stateDiagram";
import { contentOf, isSelfContained } from "./subgraphContent";

// TALA's name of each direction a diagram can flow in. A diagram without one flows top down.
const DIRECTIONS = {
  TB: "down",
  TD: "down",
  BT: "up",
  LR: "right",
  RL: "left",
};

// Outline that lines end on, for the node types that aren't drawn as a box.
const SHAPES = {
  [NODE_TYPES.Decision]: "diamond",
  [STATE_NODE_TYPES.Choice]: "diamond",
  [STATE_NODE_TYPES.Start]: "circle",
  [STATE_NODE_TYPES.End]: "circle",
};

// Size of a subgraph without nodes or subgraphs in it.
const EMPTY_SUBGRAPH_SIZE = { width: 160, height: 56 };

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
 * Direction a subgraph's content flows in, when it has one of its own that it can follow
 *
 * @param {Object} graphModel Graph model
 * @param {Object} subgraph Subgraph of the graph model
 * @returns {string|undefined}
 */
function ownDirection(graphModel, subgraph) {
  if (!subgraph.direction) return undefined;
  return isSelfContained(graphModel, contentOf(graphModel, subgraph.id))
    ? DIRECTIONS[subgraph.direction]
    : undefined;
}

/**
 * Graph model as TALA lays it out, see Request in tala/layout.go
 *
 * A relation whose text names its target first flows from its target to its source.
 *
 * @param {Object} graphModel Graph model
 * @param {Object} sizes Sizes to lay out
 * @returns {Object}
 */
function talaGraph(graphModel, sizes) {
  return {
    direction: DIRECTIONS[graphModel.direction] ?? "down",
    nodes: graphModel.nodes.map((node) => ({
      id: node.id,
      parent: node.parent ?? undefined,
      shape: SHAPES[node.type],
      ...sizes.nodes.get(node.id),
    })),
    groups: (graphModel.subgraphs ?? []).map((subgraph) => ({
      id: subgraph.id,
      parent: subgraph.parent ?? undefined,
      direction: ownDirection(graphModel, subgraph),
      ...EMPTY_SUBGRAPH_SIZE,
    })),
    edges: graphModel.edges.map((edge) => ({
      id: edge.id,
      source: edge.markerFirst ? edge.target : edge.source,
      target: edge.markerFirst ? edge.source : edge.target,
      label: drawnLabel(sizes.labels.get(edge.id)),
    })),
  };
}

/**
 * Layout engine that lays out a graph model with TALA
 *
 * TALA runs as a program outside the browser. It takes longer than dagre, places nodes more
 * compactly and draws relations as lines with right angles.
 */
export const TalaAdapter = {
  name: "tala",
  label: "TALA",
  // A layout takes too long to try every place a dragged node can go.
  previewsMoves: false,

  /**
   * Lays out a graph model
   *
   * Nodes and subgraphs are anchored at their top-left corner. Each route starts and ends on the
   * outline of its nodes. Like in Mermaid, a subgraph flows in a direction of its own when no
   * relation crosses into its content from outside it.
   *
   * @param {Object} graphModel Graph model to lay out
   * @param {Object} sizes Sizes to lay out
   * @param {Map<string, Object>} sizes.nodes Size of each node's box, by node id
   * @param {Map<string, Object>} sizes.labels Size of each relation label, by relation id
   * @param {Object} programs
   * @param {(graph: Object) => Promise<Object>} programs.run Runs TALA on a graph and returns it
   * laid out, see tala/layout.go for both
   * @returns {Promise<Object>} Positioned model
   */
  async layout(graphModel, sizes, { run }) {
    const laidOut = await run(talaGraph(graphModel, sizes));
    return {
      nodes: laidOut.nodes,
      subgraphs: laidOut.groups,
      edges: laidOut.edges.map((route, i) =>
        graphModel.edges[i].markerFirst
          ? { ...route, points: route.points.toReversed() }
          : route,
      ),
      edgeCurve: "orthogonal",
    };
  },
};
