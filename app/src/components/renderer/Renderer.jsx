import { GraphView } from "./GraphView";
import { ErrorBanner } from "../ui/ErrorBanner";

/**
 * Renders the diagram's positional model with the error (if any)
 *
 * Takes a positional model created by a layout engine and renders it. Also includes editor features.
 * Differences between two versions of the diagram can be drawn on it.
 *
 * @param {Object} props
 * @param {Object} props.graph Diagram's graph model
 * @param {Object} props.positioned Positional model of the graph
 * @param {Object} [props.editing] Editor features (if any), the diagram is read-only without them
 * @param {(command: Object) => void} props.editing.apply Applies an edit command to the diagram
 * @param {Function} props.editing.NodeInspector Inspector shown for a selected node
 * @param {Function} props.editing.EdgeInspector Inspector shown for a selected edge
 * @param {Object} [props.changes] Differences to draw on the graph (if any)
 * @returns {JSX.Element}
 */
export function Renderer({ graph, positioned, editing, changes }) {
  return (
    <>
      <ErrorBanner />
      <GraphView
        graph={graph}
        positioned={positioned}
        editing={editing}
        changes={changes}
      />
    </>
  );
}
