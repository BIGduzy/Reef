import { NodeToolbar, Position } from "@xyflow/react";
import { TrashIcon } from "../ui/icons";
import { PICKABLE_MINDMAP_TYPES } from "../../domain/mindmap";
import { StyleClassSwatches } from "./StyleClassSwatches";
import { MindmapShapeOutline } from "../renderer/MindmapShape";

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index NodeToolbar sets inline.
const INSPECTOR_STYLE = { zIndex: 20 };

/**
 * Field for a node's icon, such as fa fa-book
 *
 * Enter or leaving the field sets it, and Escape puts back what it was.
 *
 * @param {Object} props
 * @param {string|null} props.icon Icon of the node (if any)
 * @param {(icon: string) => void} props.onSet Called with the typed icon
 * @returns {JSX.Element}
 */
function IconField({ icon, onSet }) {
  return (
    <label className="mindmap-inspector-icon">
      <span>Icon</span>
      <input
        // A new icon from outside replaces what the field shows.
        key={icon ?? ""}
        defaultValue={icon ?? ""}
        placeholder="fa fa-book"
        size={12}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") event.target.blur();
          if (event.key === "Escape") {
            event.target.value = icon ?? "";
            event.target.blur();
          }
        }}
        onBlur={(event) => {
          if (event.target.value.trim() !== (icon ?? ""))
            onSet(event.target.value);
        }}
      />
    </label>
  );
}

/**
 * Inspector for a node of a mindmap
 *
 * Shows the shapes to pick from with the current one highlighted, a field for the node's icon and
 * a delete button, which deletes the node with everything below it. The root can't be deleted.
 * Below them are the colors of the legend to give the idea. Picking the color it has again removes
 * it.
 *
 * @param {Object} props
 * @param {string} props.nodeId Node to inspect
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {Object|null} props.node Node to inspect (if any)
 * @param {Object[]} props.classDefs Colors of the legend
 * @param {string|null} props.currentClassName Color of the legend the idea has (if any)
 * @param {(className: string|null) => void} props.onSetClass Called with the picked color, or null to remove it
 * @param {(command: Object) => void} props.apply Applies an edit command to the diagram
 * @param {(type: string) => void} props.onSetType Called with the picked shape
 * @param {() => void} props.onDelete Called when the user deletes the node
 * @returns {JSX.Element}
 */
export function MindmapInspector({
  nodeId,
  isVisible,
  node,
  classDefs,
  currentClassName,
  apply,
  onSetType,
  onSetClass,
  onDelete,
}) {
  const isRoot = node?.role === "Root";
  return (
    <NodeToolbar
      nodeId={nodeId}
      isVisible={isVisible}
      position={Position.Top}
      style={INSPECTOR_STYLE}
      className="node-inspector nodrag nopan"
    >
      <div className="node-inspector-row">
        <div className="mindmap-inspector-shapes">
          {PICKABLE_MINDMAP_TYPES.map((type, index) => (
            <button
              key={type}
              type="button"
              className={type === node?.type ? "is-active" : ""}
              title={`${type} (${index + 1})`}
              aria-label={type}
              onClick={() => onSetType(type)}
            >
              <svg
                viewBox="0 0 36 24"
                width="36"
                height="24"
                aria-hidden="true"
              >
                <MindmapShapeOutline type={type} width={36} height={24} />
              </svg>
            </button>
          ))}
        </div>
        <IconField
          icon={node?.icon ?? null}
          onSet={(icon) => apply({ kind: "setNodeIcon", node: nodeId, icon })}
        />
        <button
          type="button"
          className="inspector-delete"
          onClick={onDelete}
          disabled={isRoot}
          aria-label="Delete idea and everything below it"
          title={
            isRoot
              ? "The central idea can't be deleted"
              : "Delete idea and everything below it"
          }
        >
          <TrashIcon />
        </button>
      </div>
      <StyleClassSwatches
        classDefs={classDefs}
        currentClassName={currentClassName}
        onSetClass={onSetClass}
      />
    </NodeToolbar>
  );
}
