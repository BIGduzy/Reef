import { isBorderCrossed } from "../../domain/layout";
import { GroupIcon, TrashIcon, UngroupIcon } from "../ui/icons";
import { SUBGRAPH_DIRECTIONS } from "../../editing/subgraphEdits";
import { StyleClassSwatches } from "./StyleClassSwatches";
import { NodeInspectorToolbar } from "./InspectorToolbar";

// Arrow of each direction a subgraph's content can flow in, or none to follow the diagram's.
const ARROWS = { TB: "↓", LR: "→", BT: "↑", RL: "←" };

/**
 * Inspector for a subgraph
 *
 * Shows the directions its content can flow in with the current one highlighted, a button that
 * puts it in a new subgraph, one that ungroups it and keeps its content, and one that deletes it
 * with everything in it. A direction that has no effect, because a relation crosses the border of the
 * subgraph, comes with a line that says so. Below them are what else the diagram type can set on it (if anything) and
 * the classes (if any) to style it with.
 *
 * @param {Object} props
 * @param {string} [props.subgraphId] Subgraph to inspect (if any)
 * @param {string[]} [props.toolbarIds] Ids the subgraph can have while an edit that changes its id
 * is being applied
 * @param {Object|null} props.subgraph Subgraph to inspect (if any)
 * @param {Object} props.graph Graph the subgraph is in
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {() => void} props.onGroup Called when the user puts the subgraph in a new subgraph
 * @param {() => void} props.onRemoved Called when the subgraph is ungrouped or deleted
 * @param {string} [props.name] What the diagram type calls a subgraph, such as composite state
 * @param {JSX.Element} [props.children] What else the diagram type can set on it (if anything)
 * @returns {JSX.Element}
 */
export function SubgraphInspector({
  subgraphId,
  toolbarIds = subgraphId,
  subgraph,
  graph,
  name = "subgraph",
  classDefs,
  apply,
  onGroup,
  onRemoved,
  children,
}) {
  const ignoresDirection =
    !!subgraph?.direction && isBorderCrossed(graph, subgraph.id);
  return (
    <NodeInspectorToolbar nodeId={toolbarIds} isVisible={!!subgraph}>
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
      {ignoresDirection && (
        <p className="inspector-hint">
          Follows the diagram’s direction, because a relation crosses its border
        </p>
      )}
      {children}
      <StyleClassSwatches
        classDefs={classDefs}
        currentClassName={subgraph?.className ?? null}
        onSetClass={(className) =>
          apply({ kind: "setSubgraphClass", subgraph: subgraphId, className })
        }
      />
    </NodeInspectorToolbar>
  );
}
