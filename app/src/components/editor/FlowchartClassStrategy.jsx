import { useMemo } from "react";
import { Renderer } from "../renderer/Renderer";
import { applyGraphEdit } from "../../pipeline/applyGraphEdit";
import { layoutNewSteps, layoutNodeMoves } from "../../pipeline/nodeMove";
import { EdgeInspector } from "./EdgeInspector";
import { NodeInspector } from "./NodeInspector";

const inspectorsByType = {
  Flowchart: { NodeInspector, EdgeInspector },
};

/**
 * Render strategy for flowcharts and class diagrams
 *
 * Renders a diagram's positional model and the editor features
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram to show
 * @param {string} props.tabName Tab the diagram is open in
 * @returns {JSX.Element}
 */
export function FlowchartClassStrategy({ diagram, tabName }) {
  // Editor features for this diagram type, which apply edits and show the node and edge
  // inspectors. Diagram types without inspectors get no editor features and are shown read-only.
  const editing = useMemo(() => {
    const inspectors = inspectorsByType[diagram.type];
    if (!inspectors) return undefined;
    return {
      apply: (command) => applyGraphEdit(tabName, command),
      // Lays out every place a dragged node can move to.
      layoutMoves: (graph, positioned, nodeId) =>
        layoutNodeMoves({ type: diagram.type, graph, positioned, nodeId }),
      // Lays out every place a new step after a node can go.
      layoutNewSteps: (graph, source, id) =>
        layoutNewSteps({ type: diagram.type, graph, source, id }),
      ...inspectors,
    };
  }, [diagram.type, tabName]);

  return (
    <Renderer
      graph={diagram.graph}
      positioned={diagram.positioned}
      editing={editing}
    />
  );
}
