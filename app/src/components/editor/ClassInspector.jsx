import { NodeToolbar, Position } from "@xyflow/react";
import { NoteIcon, TrashIcon } from "../ui/icons";
import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  NOTE_NODE_TYPE,
  STEREOTYPES,
  nextNoteId,
} from "../../domain/classDiagram";
import { StyleClassSwatches } from "./StyleClassSwatches";

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index NodeToolbar sets inline.
const INSPECTOR_STYLE = { zIndex: 20 };

// Label of the delete button for each node type of a class diagram.
const DELETE_LABELS = {
  [CLASS_NODE_TYPE]: "Delete class",
  [NOTE_NODE_TYPE]: "Delete note",
  [INTERFACE_NODE_TYPE]: "Delete interface",
};

/**
 * Stereotypes to offer for a class, the common ones and any other the class has
 *
 * @param {string[]} annotations Stereotypes of the class
 * @returns {string[]}
 */
function offeredStereotypes(annotations) {
  return [
    ...STEREOTYPES,
    ...annotations.filter((a) => !STEREOTYPES.includes(a)),
  ];
}

/**
 * Inspector for a class or a note in a class diagram
 *
 * A class has its stereotype to pick, a button that adds a note for it, the classes (if any) to
 * style it with and a delete button. Picking the stereotype it already has removes it. A note or a
 * lollipop interface only has the delete button.
 *
 * @param {Object} props
 * @param {string} props.nodeId Node to inspect
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {Object|null} props.node Node to inspect (if any)
 * @param {Object} props.graph Graph the node is in
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {string|null} props.currentClassName Class the node is styled with (if any)
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {(id: string) => void} props.onEditNode Selects a node and edits its text
 * @param {(className: string|null) => void} props.onSetClass Called with the picked class, or null to remove it
 * @param {() => void} props.onDelete Called when the user deletes the node
 * @returns {JSX.Element}
 */
export function ClassInspector({
  nodeId,
  isVisible,
  node,
  graph,
  classDefs,
  currentClassName,
  apply,
  onEditNode,
  onSetClass,
  onDelete,
}) {
  const isClass = node?.type === CLASS_NODE_TYPE;
  const deleteLabel = DELETE_LABELS[node?.type] ?? "Delete note";
  const annotations = node?.annotations ?? [];
  const setStereotype = (stereotype) =>
    apply({
      kind: "setClassAnnotations",
      node: nodeId,
      annotations:
        stereotype && !annotations.includes(stereotype) ? [stereotype] : [],
    });
  const addNote = () => {
    const id = nextNoteId(graph.nodes);
    apply({ kind: "addNote", node: nodeId, id, text: "Note" });
    onEditNode(id);
  };
  return (
    <NodeToolbar
      nodeId={nodeId}
      isVisible={isVisible}
      position={Position.Top}
      style={INSPECTOR_STYLE}
      className="node-inspector nodrag nopan"
    >
      <div className="node-inspector-row">
        {isClass && (
          <div className="class-inspector-stereotypes">
            <button
              type="button"
              className={annotations.length === 0 ? "is-active" : ""}
              title="No stereotype (1)"
              onClick={() => setStereotype(null)}
            >
              None
            </button>
            {offeredStereotypes(annotations).map((stereotype) => {
              const index = STEREOTYPES.indexOf(stereotype);
              return (
                <button
                  key={stereotype}
                  type="button"
                  className={
                    annotations.includes(stereotype) ? "is-active" : ""
                  }
                  title={
                    index === -1 ? stereotype : `${stereotype} (${index + 2})`
                  }
                  onClick={() => setStereotype(stereotype)}
                >
                  «{stereotype}»
                </button>
              );
            })}
          </div>
        )}
        {isClass && (
          <button
            type="button"
            className="inspector-action"
            onClick={addNote}
            aria-label="Add note"
            title="Add note"
          >
            <NoteIcon />
          </button>
        )}
        <button
          type="button"
          className="inspector-delete"
          onClick={onDelete}
          aria-label={deleteLabel}
          title={deleteLabel}
        >
          <TrashIcon />
        </button>
      </div>
      {isClass && (
        <StyleClassSwatches
          classDefs={classDefs}
          currentClassName={currentClassName}
          onSetClass={onSetClass}
        />
      )}
    </NodeToolbar>
  );
}
