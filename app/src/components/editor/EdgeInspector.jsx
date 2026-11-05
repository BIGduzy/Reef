import { EdgeToolbar } from "@xyflow/react";
import { TrashIcon } from "../ui/icons";
import { RELATIONS } from "../renderer/relationStyles";

// Relations a user can pick for a flowchart edge.
const FLOWCHART_RELATIONS = [
  { key: "arrow", name: "Flow" },
  { key: "open", name: "Link" },
  { key: "dotted", name: "Alternative" },
];

const INSPECTOR_STYLE = {
  // Keeps the inspector above the edge label it can overlap.
  zIndex: 20,
};

/**
 * Small preview of a relation's line, drawn the way the edge itself is drawn
 *
 * @param {Object} props
 * @param {string} props.relationKey Relation to preview
 * @returns {JSX.Element}
 */
function RelationPreview({ relationKey }) {
  const { marker, dashed, thick } = RELATIONS[relationKey];
  return (
    <svg
      className="relation-preview"
      viewBox="0 0 32 10"
      width="32"
      height="10"
      aria-hidden="true"
    >
      <line
        x1="2"
        y1="5"
        x2={marker ? 24 : 30}
        y2="5"
        stroke="currentColor"
        strokeWidth={thick ? 3 : 1.5}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      {marker && <path d="M23,1 L30,5 L23,9 z" fill="currentColor" />}
    </svg>
  );
}

/**
 * Inspector for an edge in a flowchart
 *
 * Shows the relations to pick from, with the current one highlighted, and a button to delete the
 * edge.
 *
 * @param {Object} props
 * @param {string} props.edgeId Edge to inspect
 * @param {number} props.x Horizontal position to show the inspector at, in diagram coordinates
 * @param {number} props.y Vertical position to show the inspector at, in diagram coordinates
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
  relation,
  isVisible,
  onSetRelation,
  onDelete,
}) {
  return (
    <EdgeToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      alignY="bottom"
      isVisible={isVisible}
      style={INSPECTOR_STYLE}
      className="edge-inspector nodrag nopan"
    >
      <div className="edge-inspector-relations">
        {FLOWCHART_RELATIONS.map(({ key, name }) => (
          <button
            key={key}
            type="button"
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
    </EdgeToolbar>
  );
}
