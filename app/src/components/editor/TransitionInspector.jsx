import { TrashIcon } from "../ui/icons";
import { NOTE_LINK } from "../../domain/classDiagram";
import { EdgeInspectorToolbar } from "./InspectorToolbar";

/**
 * Inspector for a transition of a state diagram, with a button to delete it
 *
 * The line between a note and its state has no inspector.
 *
 * @param {Object} props
 * @param {string} props.edgeId Transition to inspect
 * @param {number} props.x Horizontal middle of the relation's label, in diagram coordinates
 * @param {number} props.y Vertical middle of the relation's label, in diagram coordinates
 * @param {number} props.labelHeight Height of the relation's label
 * @param {Object} [props.edge] Transition to inspect (if any)
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {() => void} props.onDelete Called when the user deletes the transition
 * @returns {JSX.Element}
 */
export function TransitionInspector({
  edgeId,
  x,
  y,
  labelHeight,
  edge,
  isVisible,
  onDelete,
}) {
  return (
    <EdgeInspectorToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      labelHeight={labelHeight}
      isVisible={isVisible && edge?.relation !== NOTE_LINK}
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
    </EdgeInspectorToolbar>
  );
}
