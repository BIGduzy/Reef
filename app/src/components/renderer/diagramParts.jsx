// Height of the title above a diagram, and the room between it and the diagram.
const TITLE_HEIGHT = 28;
const TITLE_GAP = 16;

/**
 * Title of a diagram, drawn above it
 *
 * @param {Object} props
 * @param {Object} props.data Title of the diagram
 * @returns {JSX.Element}
 */
export function DiagramTitle({ data }) {
  return <div className="diagram-title">{data.title}</div>;
}

/**
 * Title of the diagram (if any), centered above everything in it
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Drawn model with node and subgraph boxes
 * @returns {Object[]}
 */
export function titleNodes(graph, drawnModel) {
  const boxes = [...drawnModel.nodes, ...(drawnModel.subgraphs ?? [])];
  if (!graph.title || boxes.length === 0) return [];
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const width = right - left;
  return [
    {
      id: "diagram-title",
      type: "diagramTitle",
      position: { x: left, y: top - TITLE_HEIGHT - TITLE_GAP },
      data: { title: graph.title },
      selectable: false,
      draggable: false,
      connectable: false,
      focusable: false,
      style: { width, height: TITLE_HEIGHT, pointerEvents: "none" },
      measured: { width, height: TITLE_HEIGHT },
    },
  ];
}

/**
 * Style a node is drawn with, from the default class, its own class and its own style, in that order
 *
 * @param {Object} node Node of the graph
 * @param {Object[]} [classDefs] Classes defined in the diagram (if any)
 * @returns {Object|null}
 */
export function drawnStyle(node, classDefs = []) {
  const styleOf = (name) =>
    name ? classDefs.find((c) => c.name === name)?.style : null;
  const style = {
    ...styleOf("default"),
    ...styleOf(node.className),
    ...node.style,
  };
  return Object.keys(style).length > 0 ? style : null;
}

/**
 * How many subgraphs a subgraph is in
 *
 * @param {Object[]} subgraphs Subgraphs of the graph model
 * @param {Object} subgraph Subgraph to count for
 * @returns {number}
 */
export function subgraphDepth(subgraphs, subgraph) {
  const parent = subgraphs.find((s) => s.id === subgraph.parent);
  return parent ? 1 + subgraphDepth(subgraphs, parent) : 0;
}
