import { NODE_TYPES } from "../flowchart/nodeTypes";
import { MINDMAP_NODE_TYPES } from "../mindmap";
import { STATE_NODE_TYPES } from "../stateDiagram";
import { contentOf, isSelfContained } from "./subgraphContent";

// Directions a graph can flow in. A graph without one flows top down.
const DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

// Outline that lines end on, for the node types that aren't drawn as a box.
const SHAPES = {
  [NODE_TYPES.Decision]: "diamond",
  [STATE_NODE_TYPES.Choice]: "diamond",
  [STATE_NODE_TYPES.Start]: "circle",
  [STATE_NODE_TYPES.End]: "circle",
  [MINDMAP_NODE_TYPES.Circle]: "circle",
};

/**
 * What a graph model can say about how it is laid out, which every layout engine gets
 *
 * - `direction` is the direction it flows in.
 * - `layoutStyle` says that it is a tree, and names the layout engine for trees it is laid out with
 *   until the user picks another, such as radial.
 * - `shapesInRow` and `boundariesInRow` say how many nodes and subgraphs without relations go next
 *   to each other. Without them such items go wherever the engine puts them.
 * - `keepsRelationsClear` asks for relations and their labels to keep clear of everything they
 *   don't belong to, and for subgraphs to be drawn around the relations in them.
 */
const LAYOUT_FIELDS = [
  "direction",
  "layoutStyle",
  "shapesInRow",
  "boundariesInRow",
  "keepsRelationsClear",
];

/**
 * The part of a graph model that says how it is laid out
 *
 * @param {Object} graphModel Graph model
 * @returns {Object} The fields that are set
 */
export function layoutFields(graphModel) {
  return Object.fromEntries(
    LAYOUT_FIELDS.filter((field) => graphModel[field]).map((field) => [
      field,
      graphModel[field],
    ]),
  );
}

/**
 * Whether a relation is laid out from its target to its source
 *
 * A relation whose text names its target first flows from its target. One from a node to itself
 * has no other way to go.
 *
 * @param {Object} edge Edge of a graph model
 * @returns {boolean}
 */
function flowsBack(edge) {
  return edge.markerFirst === true && edge.source !== edge.target;
}

/**
 * Graph in the form every layout engine takes, whatever the diagram is
 *
 * It only holds what matters for a layout. Every item has its size, a relation runs in the
 * direction it flows in, and a subgraph only has a direction of its own when it can follow it.
 * Like in Mermaid, that is when no relation crosses into its content from outside it.
 *
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out, see drawnSizes
 * @returns {Object} The graph's layout fields, with a `direction`, and its items
 * - `nodes`, each with an id, parent, shape (diamond, circle or none for a box), width and height
 * - `subgraphs`, each with an id, parent, direction (if any) and the size of its `title`
 * - `edges`, each with an id, source, target and the size of its `label` (if any)
 */
function layoutGraph(graphModel, sizes) {
  return {
    ...layoutFields(graphModel),
    direction: DIRECTIONS[graphModel.direction] ?? "TB",
    nodes: graphModel.nodes.map((node) => ({
      id: node.id,
      parent: node.parent ?? null,
      shape: SHAPES[node.type],
      ...sizes.nodes.get(node.id),
    })),
    subgraphs: (graphModel.subgraphs ?? []).map((subgraph) => ({
      id: subgraph.id,
      parent: subgraph.parent ?? null,
      direction:
        subgraph.direction &&
        isSelfContained(graphModel, contentOf(graphModel, subgraph.id))
          ? DIRECTIONS[subgraph.direction]
          : undefined,
      title: sizes.titles.get(subgraph.id),
    })),
    edges: graphModel.edges.map((edge) => ({
      id: edge.id,
      source: flowsBack(edge) ? edge.target : edge.source,
      target: flowsBack(edge) ? edge.source : edge.target,
      label: sizes.labels.get(edge.id),
    })),
  };
}

/**
 * Lays a graph model out with a layout engine
 *
 * This is the one way to run an engine. It prepares the graph, so an engine knows nothing about
 * diagrams, and gives the routes back from each relation's source to its target.
 *
 * @param {Object} engine Layout engine
 * @param {Object} graphModel Graph model to lay out
 * @param {Object} sizes Sizes to lay out, see drawnSizes
 * @param {Object} [programs] Programs for an engine that runs outside the browser
 * @param {(graph: Object) => Promise<Object>} programs.run Runs the engine's program on a graph
 * @returns {Promise<Object>} Positioned model, with nodes and subgraphs anchored at their top-left
 * corner
 */
export async function layOut(engine, graphModel, sizes, programs) {
  const positioned = await engine.layout(
    layoutGraph(graphModel, sizes),
    programs,
  );
  return {
    ...positioned,
    edges: positioned.edges.map((route, i) =>
      flowsBack(graphModel.edges[i])
        ? { ...route, points: route.points.toReversed() }
        : route,
    ),
  };
}
