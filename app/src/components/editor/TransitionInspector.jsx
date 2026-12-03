import { EdgeToolbar } from "@xyflow/react";
import { TrashIcon } from "../ui/icons";
import { NOTE_LINK } from "../../domain/classDiagram";

const INSPECTOR_STYLE = {
  // Keeps the inspector above the edge label it can overlap.
  zIndex: 20,
};

/**
 * Inspector for a transition of a state diagram, with a button to delete it
 *
 * The line between a note and its state has no inspector.
 *
 * @param {Object} props
 * @param {string} props.edgeId Transition to inspect
 * @param {number} props.x Horizontal position to show the inspector at, in diagram coordinates
 * @param {number} props.y Vertical position to show the inspector at, in diagram coordinates
 * @param {Object} [props.edge] Transition to inspect (if any)
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {() => void} props.onDelete Called when the user deletes the transition
 * @returns {JSX.Element}
 */
export function TransitionInspector({
  edgeId,
  x,
  y,
  edge,
  isVisible,
  onDelete,
}) {
  return (
    <EdgeToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      alignY="bottom"
      isVisible={isVisible && edge?.relation !== NOTE_LINK}
      style={INSPECTOR_STYLE}
      className="edge-inspector nodrag nopan"
    >
      <button
        type="button"
        className="inspector-delete"
        onClick={onDelete}
        aria-label="Delete transition"
        title="Delete transition"
      >
        <TrashIcon />
      </button>
    </EdgeToolbar>
  );
}
