import { Handle, Position, useConnection } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { c4Colors, C4_NODE_TYPES, isC4Element } from "../../domain/c4";
import { NODE_TYPES } from "../../domain/flowchart";
import { flowchartLabel } from "../../domain/geometry/drawnGeometry";
import {
  CLASS_NODE_TYPE,
  INTERFACE_NODE_TYPE,
  NOTE_NODE_TYPE,
} from "../../domain/classDiagram";
import {
  isFontAwesome,
  isMindmapNode,
  markdownParts,
  MINDMAP_NODE_TYPES,
  shownLines,
} from "../../domain/mindmap";
import { hidesLabel, STATE_NODE_TYPES } from "../../domain/stateDiagram";
import { C4DetailsBefore, C4Element, C4ShapeOutline } from "./C4Element";
import { ChangeButtons } from "./ChangeButtons";
import { MindmapShapeOutline, SVG_SHAPES } from "./MindmapShape";
import { ClassBox, clickedPart, InPlaceField } from "./ClassBox";
import { ViewLink } from "./ViewLink";
import { useDoubleClick } from "./useDoubleClick";

// How each node type is drawn, for the types not drawn as a box.
const SHAPE_CLASSES = {
  [NODE_TYPES.Terminator]: "graph-node-stadium",
  [NODE_TYPES.Decision]: "graph-node-diamond",
  [CLASS_NODE_TYPE]: "graph-node-class",
  [NOTE_NODE_TYPE]: "graph-node-note",
  [INTERFACE_NODE_TYPE]: "graph-node-interface",
  [MINDMAP_NODE_TYPES.Plain]: "graph-node-mindmap graph-node-mindmap-plain",
  [MINDMAP_NODE_TYPES.Square]: "graph-node-mindmap graph-node-mindmap-square",
  [MINDMAP_NODE_TYPES.Rounded]: "graph-node-mindmap graph-node-mindmap-rounded",
  [MINDMAP_NODE_TYPES.Circle]: "graph-node-mindmap graph-node-mindmap-circle",
  [MINDMAP_NODE_TYPES.Cloud]: "graph-node-mindmap graph-node-mindmap-outlined",
  [MINDMAP_NODE_TYPES.Bang]: "graph-node-mindmap graph-node-mindmap-outlined",
  [MINDMAP_NODE_TYPES.Hexagon]:
    "graph-node-mindmap graph-node-mindmap-outlined",
  [STATE_NODE_TYPES.State]: "graph-node-state",
  [STATE_NODE_TYPES.Start]: "graph-node-state-start",
  [STATE_NODE_TYPES.End]: "graph-node-state-end",
  [STATE_NODE_TYPES.Choice]: "graph-node-diamond graph-node-state-choice",
  [STATE_NODE_TYPES.Fork]: "graph-node-state-bar",
  [STATE_NODE_TYPES.Join]: "graph-node-state-bar",
  [C4_NODE_TYPES.Person]: "graph-node-c4",
  [C4_NODE_TYPES.System]: "graph-node-c4",
  [C4_NODE_TYPES.Container]: "graph-node-c4",
  [C4_NODE_TYPES.Component]: "graph-node-c4",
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
 * Inline style of an element of a C4 diagram, in the colors of its type where it has none of its own
 *
 * @param {Object} data Data of the node
 * @returns {Object}
 */
function c4Style(data) {
  const { fill, color } = c4Colors(data);
  const own = Object.entries(data.style ?? {}).filter(([, value]) => value);
  return nodeStyle({ fill, color, ...Object.fromEntries(own) });
}

/**
 * Label of a node of a mindmap, wrapped the way its size was worked out, with **bold** and
 * *italic* text, below its icon (if any)
 *
 * A Font Awesome icon is drawn as the icon. Any other icon, whose font Reef doesn't have, is shown
 * by its name.
 *
 * @param {Object} props
 * @param {string} props.label Label of the node
 * @param {string|null} [props.icon] Icon of the node (if any), such as fa fa-book
 * @param {Object|null} [props.glyph] SVG glyph when drawing without icon fonts, or null for a name
 * @returns {JSX.Element}
 */
function MindmapLabel({ label, icon, glyph }) {
  const useFont = icon && glyph === undefined && isFontAwesome(icon);
  return (
    <span className="graph-node-label mindmap-label">
      {glyph && (
        <svg
          className="mindmap-icon-glyph"
          viewBox={glyph.viewBox.join(" ")}
          width={(15 * glyph.width) / glyph.height}
          aria-label={icon}
        >
          <metadata>
            Font Awesome Free by Fonticons, Inc.
            https://fontawesome.com/license/free (CC BY 4.0)
          </metadata>
          <path fill="currentColor" d={glyph.path} />
        </svg>
      )}
      {useFont && <i className={`${icon} mindmap-icon-glyph`} title={icon} />}
      {icon && !glyph && !useFont && (
        <span className="mindmap-icon" title={icon}>
          {icon
            .split(" ")
            .at(-1)
            .replace(/^(fa|mdi)-/, "")}
        </span>
      )}
      {shownLines(label).map((line, i) => (
        <span key={i} className="mindmap-label-line">
          {markdownParts(line).map((part, j) => {
            if (part.bold) return <strong key={j}>{part.text}</strong>;
            if (part.italic) return <em key={j}>{part.text}</em>;
            return <span key={j}>{part.text}</span>;
          })}
        </span>
      ))}
    </span>
  );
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
export function handleClassName(editing, type, activeType, isOrigin) {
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
 * them. A note is drawn as a note, and a lollipop interface as its name only. A node that is a change in a diff can have buttons to accept
 * or reject it. A node of a mindmap is drawn in its shape, with its icon and its label's markdown. A
 * start, an end, a choice, a fork or a join of a state diagram is drawn as its mark only. An element
 * of a C4 diagram is drawn with its type, technology and description.
 *
 * @param {Object} props
 * @param {string} props.id Id of the node
 * @param {Object} props.data Label, node type, style, rename state and editor callbacks of the node
 * @param {number} [props.width] Width of the node's box
 * @param {number} [props.height] Height of the node's box
 * @param {boolean} [props.showHandles] Whether to include connection handles
 * @returns {JSX.Element}
 */
export function GraphNode({ id, data, width, height, showHandles = true }) {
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
  const isIdea = isMindmapNode({ type: data.type });
  const isElement = isC4Element({ type: data.type });
  // A start, an end, a choice, a fork and a join of a state diagram are drawn without their label.
  const isMark = hidesLabel({ type: data.type });
  const lastPart = useRef(null);
  const onDoubleClick = useDoubleClick(id, () => {
    if (!data.editing || isMark) return;
    const part = lastPart.current;
    if (isClass && (part === "attributes" || part === "methods"))
      data.startEditMembers(part);
    else data.startRename();
  });
  const handleNodeClick = (event) => {
    if (data.link && !data.selected) return;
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

  // The review buttons sit outside the node itself, because a diamond's clip-path would hide them.
  return (
    <>
      {data.reviewActions && (
        <ChangeButtons
          actions={data.reviewActions}
          className="diff-actions-node"
        />
      )}
      {data.detailsBefore && (
        <C4DetailsBefore before={data.detailsBefore} now={data} />
      )}
      <div
        className={className}
        style={isElement ? c4Style(data) : nodeStyle(data.style)}
        onClick={handleNodeClick}
        title={
          data.link && !data.selected ? "Open " + data.link.title : undefined
        }
      >
        {data.link && !isEditingText && !connectingFrom && (
          <ViewLink
            link={data.link}
            label={data.label}
            inspect={data.inspect}
          />
        )}
        {showHandles && (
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
        )}
        {SVG_SHAPES.has(data.type) && width && height && (
          <svg
            className="mindmap-shape"
            width={width}
            height={height}
            aria-hidden="true"
          >
            <MindmapShapeOutline
              type={data.type}
              width={width}
              height={height}
            />
          </svg>
        )}
        {isElement && width && height && (
          <C4ShapeOutline
            type={data.type}
            store={data.store}
            width={width}
            height={height}
          />
        )}
        {isElement && <C4Element data={data} fieldRef={inputRef} />}
        {isClass && <ClassBox data={data} fieldRef={inputRef} />}
        {!isClass && !isElement && renaming && (
          <InPlaceField
            value={data.label}
            multiline={isNote || (isIdea && data.label.includes("\n"))}
            className={
              isNote ? "graph-node-note-field" : "graph-node-label-input"
            }
            onCommit={data.commitRename}
            onCancel={data.cancelRename}
            fieldRef={inputRef}
          />
        )}
        {isIdea && !renaming && (
          <MindmapLabel
            label={data.label}
            icon={data.icon}
            glyph={data.glyph}
          />
        )}
        {!isClass && !isIdea && !isElement && !isMark && !renaming && (
          <span className="graph-node-label">
            {data.type in NODE_TYPES ? flowchartLabel(data.label) : data.label}
          </span>
        )}
        {showHandles && (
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
        )}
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
