import { Handle, Position, useConnection } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { NODE_TYPES } from "../../domain/flowchart";
import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  NOTE_NODE_TYPE,
} from "../../domain/classDiagram";
import { AcceptChangeButton } from "./AcceptChangeButton";
import { ClassBox, clickedPart, InPlaceField } from "./ClassBox";
import { useDoubleClick } from "./useDoubleClick";

// How each node type is drawn, for the types not drawn as a box.
const SHAPE_CLASSES = {
  [NODE_TYPES.Terminator]: "graph-node-stadium",
  [NODE_TYPES.Decision]: "graph-node-diamond",
  [CLASS_NODE_TYPE]: "graph-node-class",
  [NOTE_NODE_TYPE]: "graph-node-note",
  [INTERFACE_NODE_TYPE]: "graph-node-interface",
};

/**
 * Inline style of a node from its Mermaid style (if any)
 *
 * Fill, stroke, stroke width and dashes are set as CSS variables, because a diamond draws its fill
 * on a pseudo-element that only CSS variables can reach. Any dash pattern is drawn as a dashed
 * border.
 *
 * @param {Object} [style] Mermaid style with fill, stroke and color
 * @returns {Object|undefined}
 */
function nodeStyle(style) {
  if (!style) return undefined;
  const width = style["stroke-width"];
  return {
    "--node-fill": style.fill,
    "--node-stroke": style.stroke,
    "--node-stroke-width":
      width && (/^\d+(\.\d+)?$/.test(width) ? `${width}px` : width),
    "--node-border-style": style["stroke-dasharray"] ? "dashed" : undefined,
    color: style.color,
  };
}

/**
 * Class name of a node's connection handle
 *
 * In a read-only diagram the handles have no size and only anchor edges. In an editable diagram
 * they cover the whole node, so a relation can be dragged out of or dropped onto any part of it.
 * React Flow uses the handle under the pointer, so only the active handle takes the pointer.
 *
 * @param {Object} [editing] Editor features (if any)
 * @param {string} type Handle type, source or target
 * @param {string} activeType Handle type that takes the pointer
 * @param {boolean} isOrigin Whether the drag in progress started from this node, so its own handle
 *   doesn't look like a refused drop
 * @returns {string}
 */
function handleClassName(editing, type, activeType, isOrigin) {
  if (!editing) return "graph-node-handle";
  return [
    "graph-node-handle graph-node-handle-overlay",
    type === activeType && "graph-node-handle-active",
    isOrigin && "graph-node-handle-origin",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Node of a graph diagram with its label and connection handles
 *
 * Double-clicking the node renames it when the diagram is editable. A class is drawn as a class box,
 * where double-clicking the name renames it and double-clicking the attributes or methods edits
 * them. A note is drawn as a note, and a lollipop interface as its name only. A node that is a change in a diff can have a button that accepts
 * the change.
 *
 * @param {Object} props
 * @param {string} props.id Id of the node
 * @param {Object} props.data Label, node type, style, rename state and editor callbacks of the node
 * @returns {JSX.Element}
 */
export function GraphNode({ id, data }) {
  const inputRef = useRef(null);
  const renaming = data.renaming;
  const isEditingText = renaming || !!data.editingPart;

  // React Flow's pane stops a click outside the field from blurring it, so the edit is committed
  // when the node is deselected.
  useEffect(() => {
    if (data.selected || !isEditingText) return;
    data.commitRename(inputRef.current?.value ?? data.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.selected]);

  // The source handle covers the whole node while editing, so a click lands on it and bubbles up to
  // the node rather than the label. In a class box, the part the click landed on decides what is
  // edited.
  const isClass = data.type === CLASS_NODE_TYPE;
  const isNote = data.type === NOTE_NODE_TYPE;
  const lastPart = useRef(null);
  const onDoubleClick = useDoubleClick(id, () => {
    if (!data.editing) return;
    const part = lastPart.current;
    if (isClass && (part === "attributes" || part === "methods"))
      data.startEditMembers(part);
    else data.startRename();
  });
  const handleNodeClick = (event) => {
    lastPart.current = isClass ? clickedPart(event) : null;
    onDoubleClick();
  };
  // Handle type the drag in progress started from (if any), and whether it started from this node.
  // Selecting only these two values re-renders the node when a drag starts or ends, not on every
  // pointer move.
  const { connectingFrom, isOrigin } = useConnection((connection) => ({
    connectingFrom: connection.inProgress ? connection.fromHandle?.type : null,
    isOrigin: connection.inProgress && connection.fromHandle?.nodeId === id,
  }));
  const activeHandleType = connectingFrom === "source" ? "target" : "source";

  // React Flow only adds nopan to draggable nodes. Without it a double-click on the node zooms the
  // canvas.
  const className = [
    "graph-node",
    "nopan",
    data.core && "graph-node-core",
    SHAPE_CLASSES[data.type],
    data.entering && "graph-node-entering",
  ]
    .filter(Boolean)
    .join(" ");
  // Outgoing and incoming capacity are separate, so each handle checks its own. A drag always starts
  // from the source handle, so the target handle never starts one.
  const canConnectIncoming = !!data.editing && !!data.canConnectIncoming;
  const canConnectOutgoing = !!data.editing && !!data.canConnectOutgoing;

  // The accept button sits outside the node itself, because a diamond's clip-path would hide it.
  return (
    <>
      {data.accept && (
        <AcceptChangeButton
          onAccept={data.accept}
          className="diff-accept-node"
        />
      )}
      <div
        className={className}
        style={nodeStyle(data.style)}
        onClick={handleNodeClick}
      >
        <Handle
          type="target"
          position={Position.Top}
          className={handleClassName(
            data.editing,
            "target",
            activeHandleType,
            isOrigin,
          )}
          isConnectable={!!data.editing}
          isConnectableStart={false}
          isConnectableEnd={canConnectIncoming}
        />
        {isClass && <ClassBox data={data} fieldRef={inputRef} />}
        {!isClass && renaming && (
          <InPlaceField
            value={data.label}
            multiline={isNote}
            className={
              isNote ? "graph-node-note-field" : "graph-node-label-input"
            }
            onCommit={data.commitRename}
            onCancel={data.cancelRename}
            fieldRef={inputRef}
          />
        )}
        {!isClass && !renaming && (
          <span className="graph-node-label">{data.label}</span>
        )}
        <Handle
          type="source"
          position={Position.Bottom}
          className={handleClassName(
            data.editing,
            "source",
            activeHandleType,
            isOrigin,
          )}
          isConnectable={!!data.editing}
          isConnectableStart={canConnectOutgoing}
          isConnectableEnd={canConnectOutgoing}
        />
      </div>
    </>
  );
}

/**
 * Outline of the shape a node type is drawn as, as an SVG element that fills its box
 *
 * @param {Object} props
 * @param {string} props.type Node type of the node
 * @param {number} props.width Width of the node's box
 * @param {number} props.height Height of the node's box
 * @returns {JSX.Element}
 */
function ShapeOutline({ type, width, height }) {
  const inset = 1.5;
  const common = { className: "graph-node-before-shape", fill: "none" };
  if (type === NODE_TYPES.Decision) {
    const points = [
      [width / 2, inset],
      [width - inset, height / 2],
      [width / 2, height - inset],
      [inset, height / 2],
    ];
    return (
      <polygon {...common} points={points.map((p) => p.join(",")).join(" ")} />
    );
  }
  const radius = type === NODE_TYPES.Terminator ? height / 2 : 10;
  return (
    <rect
      {...common}
      x={inset}
      y={inset}
      width={width - 2 * inset}
      height={height - 2 * inset}
      rx={radius}
    />
  );
}

/**
 * What changed about a node, drawn in red over the node
 *
 * A node type that changed is drawn as a dashed outline of the old type's shape, and a label that changed is
 * shown struck through above the node.
 *
 * @param {Object} props
 * @param {Object} props.data Label, node type and size of the base version, and what changed
 * @returns {JSX.Element}
 */
export function NodeBefore({ data }) {
  const { changed } = data;
  return (
    <div className="graph-node-before" aria-hidden="true">
      {changed.label && (
        <span className="graph-node-before-caption">
          <span className="graph-node-label-before">{data.label}</span>
        </span>
      )}
      {changed.type && (
        <svg width={data.width} height={data.height}>
          <ShapeOutline
            type={data.type}
            width={data.width}
            height={data.height}
          />
        </svg>
      )}
    </div>
  );
}
