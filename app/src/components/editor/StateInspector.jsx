import { NodeToolbar, Position } from "@xyflow/react";
import {
  EndIcon,
  GroupIcon,
  NoteIcon,
  StartIcon,
  TrashIcon,
} from "../ui/icons";
import { NOTE_NODE_TYPE } from "../../domain/classDiagram";
import {
  isStartOrEnd,
  nextStateNoteId,
  PICKABLE_STATE_TYPES,
} from "../../domain/stateDiagram";
import { StyleClassSwatches } from "./StyleClassSwatches";

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index NodeToolbar sets inline.
const INSPECTOR_STYLE = { zIndex: 20 };

// Sides of its state a note can be on.
const NOTE_POSITIONS = [
  { position: "left of", name: "Left" },
  { position: "right of", name: "Right" },
];

/**
 * Inspector for a node of a state diagram
 *
 * A state shows the kinds of state to pick from, buttons that add a transition from the start of
 * its scope or to the end of it, add a note, or put the state in a new composite state, a delete
 * button and the classes (if any) to assign. A note shows the side of its state it is on, and a
 * start or an end only the delete button.
 *
 * @param {Object} props
 * @param {string} props.nodeId Node to inspect
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {Object|null} props.node Node to inspect (if any)
 * @param {Object} props.graph Graph the node is in
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {string|null} props.currentClassName Class assigned to the node (if any)
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {(id: string) => void} props.onEditNode Selects a node and edits its text
 * @param {(type: string) => void} props.onSetType Called with the picked kind of state
 * @param {(className: string|null) => void} props.onSetClass Called with the picked class, or null to remove it
 * @param {() => void} props.onGroup Called when the user puts the state in a new composite state
 * @param {() => void} props.onDelete Called when the user deletes the node
 * @returns {JSX.Element}
 */
export function StateInspector({
  nodeId,
  isVisible,
  node,
  graph,
  classDefs,
  currentClassName,
  apply,
  onEditNode,
  onSetType,
  onSetClass,
  onGroup,
  onDelete,
}) {
  const isNote = node?.type === NOTE_NODE_TYPE;
  const isState = !!node && !isNote && !isStartOrEnd(node);
  const addNote = () => {
    const id = nextStateNoteId(graph.nodes, nodeId);
    apply({ kind: "addStateNote", node: nodeId, text: "Note" });
    onEditNode(id);
  };
  const deleteLabel = isNote ? "Delete note" : "Delete state";
  return (
    <NodeToolbar
      nodeId={nodeId}
      isVisible={isVisible}
      position={Position.Top}
      style={INSPECTOR_STYLE}
      className="node-inspector nodrag nopan"
    >
      <div className="node-inspector-row">
        {isState && (
          <div className="class-inspector-stereotypes">
            {PICKABLE_STATE_TYPES.map((type, index) => (
              <button
                key={type}
                type="button"
                className={type === node.type ? "is-active" : ""}
                title={`${type} (${index + 1})`}
                onClick={() => onSetType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        )}
        {isNote && (
          <div className="class-inspector-stereotypes">
            {NOTE_POSITIONS.map(({ position, name }) => (
              <button
                key={position}
                type="button"
                className={
                  position === (node.position ?? "right of") ? "is-active" : ""
                }
                title={`Note ${position} its state`}
                onClick={() =>
                  apply({ kind: "setNotePosition", node: nodeId, position })
                }
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {isState && (
          <>
            <button
              type="button"
              className="inspector-action"
              onClick={() => apply({ kind: "addScopeStart", node: nodeId })}
              aria-label="Start here"
              title="Start here"
            >
              <StartIcon />
            </button>
            <button
              type="button"
              className="inspector-action"
              onClick={() => apply({ kind: "addScopeEnd", node: nodeId })}
              aria-label="Lead to the end"
              title="Lead to the end"
            >
              <EndIcon />
            </button>
            <button
              type="button"
              className="inspector-action"
              onClick={addNote}
              aria-label="Add note"
              title="Add note"
            >
              <NoteIcon />
            </button>
            <button
              type="button"
              className="inspector-action"
              onClick={onGroup}
              aria-label="Put in a new composite state"
              title="Put in a new composite state (G)"
            >
              <GroupIcon />
            </button>
          </>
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
      {isState && (
        <StyleClassSwatches
          classDefs={classDefs}
          currentClassName={currentClassName}
          onSetClass={onSetClass}
        />
      )}
    </NodeToolbar>
  );
}
