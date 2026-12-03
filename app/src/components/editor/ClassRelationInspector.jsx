import { EdgeToolbar } from "@xyflow/react";
import { BothEndsIcon, FlipIcon, TrashIcon } from "../ui/icons";
import { CLASS_RELATIONS, NOTE_LINK } from "../../domain/classDiagram";

// Relations that only tie something to a class, a note or a lollipop interface, and have nothing to
// pick but delete.
const TIES = new Set([NOTE_LINK, "lollipop"]);
import { RelationPreview } from "./RelationPreview";

const INSPECTOR_STYLE = {
  // Keeps the inspector above the edge label it can overlap.
  zIndex: 20,
};

/**
 * Field for the multiplicity at one end of a relation, such as 1 or 0..*
 *
 * Enter or leaving the field sets it, and Escape puts back what it was.
 *
 * @param {Object} props
 * @param {string} props.label Which end the field is for
 * @param {string|null} props.value Multiplicity at that end (if any)
 * @param {(value: string) => void} props.onSet Called with the typed multiplicity
 * @returns {JSX.Element}
 */
function MultiplicityField({ label, value, onSet }) {
  return (
    <label className="class-relation-multiplicity">
      <span>{label}</span>
      <input
        // A new value from outside, such as after a flip, replaces what the field shows.
        key={value ?? ""}
        defaultValue={value ?? ""}
        placeholder="none"
        size={4}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") event.target.blur();
          if (event.key === "Escape") {
            event.target.value = value ?? "";
            event.target.blur();
          }
        }}
        onBlur={(event) => {
          if (event.target.value.trim() !== (value ?? ""))
            onSet(event.target.value);
        }}
      />
    </label>
  );
}

/**
 * Inspector for a relation in a class diagram
 *
 * Shows the relations to pick from with the current one highlighted, the multiplicity at each end,
 * a button that draws its marker at both ends, a button that swaps the ends and a delete button.
 * Each end is named by the label of its node. The link of a note or a lollipop interface to its
 * class only has the delete button.
 *
 * @param {Object} props
 * @param {string} props.edgeId Edge to inspect
 * @param {number} props.x Horizontal position to show the inspector at, in diagram coordinates
 * @param {number} props.y Vertical position to show the inspector at, in diagram coordinates
 * @param {Object|null} props.edge Edge to inspect (if any)
 * @param {Object} props.graph Graph the edge is in
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {(relation: string) => void} props.onSetRelation Called with the relation the user picks
 * @param {() => void} props.onDelete Called when the user deletes the edge
 * @returns {JSX.Element}
 */
export function ClassRelationInspector({
  edgeId,
  x,
  y,
  edge,
  graph,
  isVisible,
  apply,
  onSetRelation,
  onDelete,
}) {
  const isTie = TIES.has(edge?.relation);
  const labelOf = (id) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const isTwoWay = !!edge?.sourceRelation;
  const setMultiplicity = (end) => (value) =>
    apply({ kind: "setEdgeMultiplicity", edge: edgeId, end, value });
  return (
    <EdgeToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      alignY="bottom"
      isVisible={isVisible}
      style={INSPECTOR_STYLE}
      className="edge-inspector class-relation-inspector nodrag nopan"
    >
      {!isTie && (
        <div className="edge-inspector-relations class-relation-kinds">
          {CLASS_RELATIONS.map(({ key, name }, index) => (
            <button
              key={key}
              type="button"
              title={`${name} (${index + 1})`}
              className={
                key === edge?.relation ? "edge-inspector-relation-active" : ""
              }
              onClick={() => onSetRelation(key)}
            >
              {name}
              <RelationPreview relationKey={key} />
            </button>
          ))}
        </div>
      )}
      {!isTie && edge && (
        <div className="class-relation-ends">
          <MultiplicityField
            label={labelOf(edge.source)}
            value={edge.sourceMultiplicity ?? null}
            onSet={setMultiplicity("source")}
          />
          <MultiplicityField
            label={labelOf(edge.target)}
            value={edge.targetMultiplicity ?? null}
            onSet={setMultiplicity("target")}
          />
          <button
            type="button"
            className={["inspector-action", isTwoWay && "is-active"]
              .filter(Boolean)
              .join(" ")}
            onClick={() =>
              apply({
                kind: "setEdgeSourceRelation",
                edge: edgeId,
                relation: isTwoWay ? null : edge.relation,
              })
            }
            aria-pressed={isTwoWay}
            aria-label="Marker at both ends"
            title="Marker at both ends"
          >
            <BothEndsIcon />
          </button>
          <button
            type="button"
            className="inspector-action"
            onClick={() => apply({ kind: "flipEdge", edge: edgeId })}
            aria-label="Swap the ends"
            title="Swap the ends"
          >
            <FlipIcon />
          </button>
        </div>
      )}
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
