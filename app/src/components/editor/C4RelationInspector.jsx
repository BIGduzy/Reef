import { C4_BACK_RELATION, C4_RELATION } from "../../domain/c4";
import {
  BothEndsIcon,
  EarlierIcon,
  FlipIcon,
  LaterIcon,
  TrashIcon,
} from "../ui/icons";
import { C4ColorPicker } from "./C4ColorPicker";
import { InspectorTextField } from "./InspectorTextField";
import { EdgeInspectorToolbar } from "./InspectorToolbar";

// Colors of a relation, with the ones it is drawn with in index.css.
const COLOR_FIELDS = [
  { key: "lineColor", name: "Line", drawn: "--ink-soft" },
  { key: "textColor", name: "Text", drawn: "--ink-soft" },
];

/**
 * Buttons that move a step of a dynamic diagram one place earlier or later
 *
 * @param {Object} props
 * @param {number} props.step Number of the step, from 1
 * @param {number} props.count Number of steps in the diagram
 * @param {(by: number) => void} props.onMove Called with -1 for earlier or 1 for later
 * @returns {JSX.Element}
 */
function StepButtons({ step, count, onMove }) {
  return (
    <>
      <button
        type="button"
        className="inspector-action"
        disabled={step === 1}
        onClick={() => onMove(-1)}
        aria-label="Move step earlier"
        title="Move step earlier"
      >
        <EarlierIcon />
      </button>
      <button
        type="button"
        className="inspector-action"
        disabled={step === count}
        onClick={() => onMove(1)}
        aria-label="Move step later"
        title="Move step later"
      >
        <LaterIcon />
      </button>
    </>
  );
}

/**
 * Inspector for a relation in a C4 diagram
 *
 * Shows fields for its technology and description, a button for its colors, one that makes it go both ways, one that
 * swaps its ends and a delete button. In a dynamic diagram, where relations are numbered steps, it
 * also has buttons that move the step.
 *
 * @param {Object} props
 * @param {string} props.edgeId Edge to inspect
 * @param {number} props.x Horizontal middle of the relation's label, in diagram coordinates
 * @param {number} props.y Vertical middle of the relation's label, in diagram coordinates
 * @param {number} props.labelHeight Height of the relation's label
 * @param {Object|null} props.edge Edge to inspect (if any)
 * @param {Object} props.graph Graph the edge is in
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {() => void} props.onDelete Called when the user deletes the edge
 * @returns {JSX.Element}
 */
export function C4RelationInspector({
  edgeId,
  x,
  y,
  labelHeight,
  edge,
  graph,
  isVisible,
  apply,
  onDelete,
}) {
  // A relation written backwards also has a marker at its start, but none at its end.
  const isTwoWay = !!edge?.sourceRelation && edge.relation !== C4_BACK_RELATION;
  const setText = (field) => (value) =>
    apply({ kind: "setC4Text", item: "edge", id: edgeId, field, value });
  return (
    <EdgeInspectorToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      labelHeight={labelHeight}
      isVisible={isVisible}
    >
      {edge && (
        <div className="node-inspector-row inspector-text-fields">
          <InspectorTextField
            key={`technology:${edgeId}:${edge.technology ?? ""}`}
            label="Technology"
            value={edge.technology}
            placeholder="none"
            multiline
            onSet={setText("technology")}
          />
          <InspectorTextField
            key={`description:${edgeId}:${edge.description ?? ""}`}
            label="Description"
            value={edge.description}
            placeholder="none"
            multiline
            onSet={setText("description")}
          />
        </div>
      )}
      {edge && (
        <C4ColorPicker
          key={edgeId}
          fields={COLOR_FIELDS}
          ownStyle={edge.relationStyle ?? null}
          onSet={(set) =>
            apply({ kind: "setC4RelationColors", edge: edgeId, ...set })
          }
          onReset={() =>
            apply({
              kind: "setC4RelationColors",
              edge: edgeId,
              lineColor: null,
            })
          }
        />
      )}
      {edge?.step && (
        <StepButtons
          step={edge.step}
          count={graph.edges.length}
          onMove={(by) => apply({ kind: "moveC4Step", edge: edgeId, by })}
        />
      )}
      <button
        type="button"
        className={`inspector-action${isTwoWay ? " is-active" : ""}`}
        onClick={() =>
          apply({
            kind: "setEdgeSourceRelation",
            edge: edgeId,
            relation: isTwoWay ? null : C4_RELATION,
          })
        }
        aria-pressed={isTwoWay}
        aria-label="Both ways"
        title={isTwoWay ? "One way (1)" : "Both ways (2)"}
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
