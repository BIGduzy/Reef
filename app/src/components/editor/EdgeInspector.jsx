import { TrashIcon } from "../ui/icons";
import { RelationPreview } from "./RelationPreview";
import { PICKABLE_RELATIONS } from "../../domain/flowchart";
import { EdgeInspectorToolbar } from "./InspectorToolbar";

/**
 * Inspector for an edge in a flowchart
 *
 * Shows the relations to pick from, with the current one highlighted, and a button to delete the
 * edge.
 *
 * @param {Object} props
 * @param {string} props.edgeId Edge to inspect
 * @param {number} props.x Horizontal middle of the relation's label, in diagram coordinates
 * @param {number} props.y Vertical middle of the relation's label, in diagram coordinates
 * @param {number} props.labelHeight Height of the relation's label
 * @param {string} props.relation Current relation of the edge
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {(relation: string) => void} props.onSetRelation Called with the relation the user picks
 * @param {() => void} props.onDelete Called when the user deletes the edge
 * @returns {JSX.Element}
 */
export function EdgeInspector({
  edgeId,
  x,
  y,
  labelHeight,
  relation,
  isVisible,
  onSetRelation,
  onDelete,
}) {
  return (
    <EdgeInspectorToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      labelHeight={labelHeight}
      isVisible={isVisible}
    >
      <div className="edge-inspector-relations">
        {PICKABLE_RELATIONS.map(({ key, name }, index) => (
          <button
            key={key}
            type="button"
            title={`${name} (${index + 1})`}
            className={key === relation ? "edge-inspector-relation-active" : ""}
            onClick={() => onSetRelation(key)}
          >
            {name}
            <RelationPreview relationKey={key} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="inspector-delete"
        onClick={onDelete}
        aria-label="Delete relation"
        title="Delete relation"
      >
        <TrashIcon />
      </button>
    </EdgeInspectorToolbar>
  );
}
