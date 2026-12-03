import { NodeToolbar, Position } from "@xyflow/react";
import { GroupIcon, TrashIcon, UngroupIcon } from "../ui/icons";
import { SUBGRAPH_DIRECTIONS } from "../../editing/subgraphEdits";
import { StyleClassSwatches } from "./StyleClassSwatches";

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index NodeToolbar sets inline.
const INSPECTOR_STYLE = { zIndex: 20 };

// Arrow of each direction a subgraph's content can flow in, or none to follow the diagram's.
const ARROWS = { TB: "↓", LR: "→", BT: "↑", RL: "←" };

/**
 * Inspector for a subgraph
 *
 * Shows the directions its content can flow in with the current one highlighted, a button that
 * puts it in a new subgraph, one that ungroups it and keeps its content, and one that deletes it
 * with everything in it. Below them are
 * the classes (if any) to style it with.
 *
 * @param {Object} props
 * @param {string} [props.subgraphId] Subgraph to inspect (if any)
 * @param {Object|null} props.subgraph Subgraph to inspect (if any)
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {() => void} props.onGroup Called when the user puts the subgraph in a new subgraph
 * @param {() => void} props.onRemoved Called when the subgraph is ungrouped or deleted
 * @param {string} [props.name] What the diagram type calls a subgraph, such as composite state
 * @returns {JSX.Element}
 */
export function SubgraphInspector({
  subgraphId,
  subgraph,
  name = "subgraph",
  classDefs,
  apply,
  onGroup,
  onRemoved,
}) {
  return (
    <NodeToolbar
      nodeId={subgraphId}
      isVisible={!!subgraph}
      position={Position.Top}
      style={INSPECTOR_STYLE}
      className="node-inspector nodrag nopan"
    >
      <div className="node-inspector-row">
        <div className="subgraph-inspector-directions">
          {SUBGRAPH_DIRECTIONS.map(({ direction, name }, index) => (
            <button
              key={name}
              type="button"
              className={
                (subgraph?.direction ?? null) === direction ? "is-active" : ""
              }
              title={`${name} (${index + 1})`}
              aria-label={name}
              onClick={() =>
                apply({
                  kind: "setSubgraphDirection",
                  subgraph: subgraphId,
                  direction,
                })
              }
            >
              {direction ? ARROWS[direction] : "Auto"}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="inspector-action"
          onClick={onGroup}
          aria-label={`Put in a new ${name}`}
          title={`Put in a new ${name} (G)`}
        >
          <GroupIcon />
        </button>
        <button
          type="button"
          className="inspector-action"
          onClick={() => {
            apply({ kind: "ungroupSubgraph", subgraph: subgraphId });
            onRemoved();
          }}
          aria-label="Ungroup, keeping its content"
          title="Ungroup, keeping its content (Delete)"
        >
          <UngroupIcon />
        </button>
        <button
          type="button"
          className="inspector-delete"
          onClick={() => {
            apply({ kind: "deleteSubgraph", subgraph: subgraphId });
            onRemoved();
          }}
          aria-label={`Delete ${name} with everything in it`}
          title={`Delete ${name} with everything in it`}
        >
          <TrashIcon />
        </button>
      </div>
      <StyleClassSwatches
        classDefs={classDefs}
        currentClassName={subgraph?.className ?? null}
        onSetClass={(className) =>
          apply({ kind: "setSubgraphClass", subgraph: subgraphId, className })
        }
      />
    </NodeToolbar>
  );
}
