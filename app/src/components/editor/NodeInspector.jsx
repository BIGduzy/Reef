import { NodeToolbar, Position } from "@xyflow/react";
import { TrashIcon } from "../ui/icons";
import { NODE_TYPES } from "../../domain/flowchart";

// Shape class for each node type, so each button is drawn in the shape it picks.
const NODE_TYPE_SHAPE_CLASSES = {
  [NODE_TYPES.Process]: "",
  [NODE_TYPES.Decision]: "node-type-diamond",
  [NODE_TYPES.Terminator]: "node-type-stadium",
};

// Keeps the inspector above the edge label it can overlap. It has to be an inline style to
// override the z-index NodeToolbar sets inline.
const INSPECTOR_STYLE = { zIndex: 20 };

/**
 * Inspector for a node in a flowchart
 *
 * Shows the node types to pick from, a button to delete the node and the classes (if any) to
 * assign. Picking the current class again removes it.
 *
 * @param {Object} props
 * @param {string} props.nodeId Node to inspect
 * @param {boolean} props.isVisible Whether the inspector is shown
 * @param {Object[]} props.classDefs Classes defined in the diagram
 * @param {string|null} props.currentClassName Class assigned to the node (if any)
 * @param {(shape: string) => void} props.onSetShape Called with the shape of the picked node type
 * @param {(className: string|null) => void} props.onSetClass Called with the picked class, or null to remove it
 * @param {() => void} props.onDelete Called when the user deletes the node
 * @returns {JSX.Element}
 */
export function NodeInspector({
  nodeId,
  isVisible,
  classDefs,
  currentClassName,
  onSetShape,
  onSetClass,
  onDelete,
}) {
  return (
    <NodeToolbar
      nodeId={nodeId}
      isVisible={isVisible}
      position={Position.Top}
      style={INSPECTOR_STYLE}
      className="node-inspector nodrag nopan"
    >
      <div className="node-inspector-row">
        <div className="node-inspector-types">
          {Object.entries(NODE_TYPES).map(([type, typeShape]) => (
            <button
              key={type}
              type="button"
              className={[
                "node-type-button",
                NODE_TYPE_SHAPE_CLASSES[typeShape],
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSetShape(typeShape)}
            >
              {type}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="inspector-delete"
          onClick={onDelete}
          aria-label="Delete node"
          title="Delete node"
        >
          <TrashIcon />
        </button>
      </div>
      {classDefs.length > 0 && (
        <div className="node-inspector-classes">
          {classDefs.map((classDef) => (
            <button
              key={classDef.name}
              type="button"
              className={[
                "node-class-swatch",
                classDef.name === currentClassName &&
                  "node-class-swatch-active",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{
                backgroundColor: classDef.style.fill,
                borderColor: classDef.style.stroke,
              }}
              title={classDef.name}
              aria-label={`Assign class ${classDef.name}`}
              onClick={() =>
                onSetClass(
                  classDef.name === currentClassName ? null : classDef.name,
                )
              }
            />
          ))}
        </div>
      )}
    </NodeToolbar>
  );
}
