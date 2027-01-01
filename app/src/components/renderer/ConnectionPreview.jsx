import { getBezierPath, Position } from "@xyflow/react";
import { RELATION_GAP } from "../../domain/geometry/drawnGeometry";
import { markerId } from "./RelationEdges";

// Size of the node that dropping a relation on empty canvas creates.
const NEW_NODE = { width: 160, height: 56 };

const OPPOSITE = {
  [Position.Top]: Position.Bottom,
  [Position.Bottom]: Position.Top,
};

/**
 * Point just above or below the middle of a node, where its relations start and end
 *
 * React Flow's own start point is the middle of the node, because the handles cover the whole node.
 *
 * @param {Object} node React Flow node
 * @param {string} position Side of the node, top or bottom
 * @returns {{x: number, y: number}}
 */
function edgeAnchor(node, position) {
  const { x, y } = node.internals.positionAbsolute;
  const width = node.measured?.width ?? 0;
  const height = node.measured?.height ?? 0;
  return {
    x: x + width / 2,
    y: position === Position.Top ? y - RELATION_GAP : y + height + RELATION_GAP,
  };
}

/**
 * What releasing the drag now would do
 *
 * Returns "connect" over a node that takes the relation, "blocked" over a node that doesn't, and
 * "new" over empty canvas. Over the node the drag started from it returns "loop" when a relation to
 * itself is valid and "origin" when it isn't.
 *
 * @param {Object} fromNode Node the drag started from
 * @param {Object} [toNode] Node under the pointer (if any)
 * @param {string} connectionStatus Whether React Flow sees the connection as valid
 * @returns {string}
 */
function dropOutcome(fromNode, toNode, connectionStatus) {
  if (!toNode) return "new";
  if (toNode.id === fromNode.id)
    return connectionStatus === "valid" ? "loop" : "origin";
  if (connectionStatus === "valid") return "connect";
  return "blocked";
}

// How far a relation from a node to itself reaches out from the node.
const LOOP_REACH = 30;

/**
 * Path of a relation from a node to itself
 *
 * Runs out of the node's exit, around its right side and back into its entry, the same way the
 * finished relation is drawn.
 *
 * @param {Object} node React Flow node
 * @returns {string} SVG path
 */
function loopPath(node) {
  const exit = edgeAnchor(node, Position.Bottom);
  const entry = edgeAnchor(node, Position.Top);
  const outside = exit.x + (node.measured?.width ?? 0) / 2 + LOOP_REACH;
  const middle = (exit.y + entry.y) / 2;
  return [
    `M${exit.x},${exit.y}`,
    `C${exit.x},${exit.y + LOOP_REACH} ${outside},${exit.y + LOOP_REACH} ${outside},${middle}`,
    `C${outside},${entry.y - LOOP_REACH} ${entry.x},${entry.y - LOOP_REACH} ${entry.x},${entry.y}`,
  ].join(" ");
}

/**
 * Line drawn while a relation is being dragged
 *
 * Starts at the edge of the node like the finished relation, and is styled by what releasing the
 * drag would do. The line always runs from an exit into an entry with the arrow at the entry. When
 * the start of a relation is moved, it runs from the pointer into the node that stays attached, so
 * the relation doesn't look turned around.
 *
 * @param {Object} props
 * @param {Object} props.fromNode Node the drag started from
 * @param {Object} [props.fromHandle] Handle the drag started from (if any)
 * @param {string} props.fromPosition Side of the node the drag started from
 * @param {Object} [props.toNode] Node under the pointer (if any)
 * @param {number} props.toX Horizontal position of the pointer
 * @param {number} props.toY Vertical position of the pointer
 * @param {string} props.connectionStatus Whether React Flow sees the connection as valid
 * @param {(source: string) => string} [props.newLabelAfter] Label the node that is created after
 * another one gets
 * @returns {JSX.Element}
 */
export function ConnectionPreview({
  fromNode,
  fromHandle,
  fromPosition,
  toNode,
  toX,
  toY,
  connectionStatus,
  newLabelAfter = () => "New step",
}) {
  const outcome = dropOutcome(fromNode, toNode, connectionStatus);
  const toPosition = OPPOSITE[fromPosition] ?? Position.Top;
  const from = edgeAnchor(fromNode, fromPosition);
  const to =
    outcome === "connect" ? edgeAnchor(toNode, toPosition) : { x: toX, y: toY };
  const [start, startPosition, end, endPosition] =
    fromHandle?.type === "target"
      ? [to, toPosition, from, fromPosition]
      : [from, fromPosition, to, toPosition];
  const [bezier] = getBezierPath({
    sourceX: start.x,
    sourceY: start.y,
    sourcePosition: startPosition,
    targetX: end.x,
    targetY: end.y,
    targetPosition: endPosition,
  });
  const newLabel = outcome === "new" ? newLabelAfter(fromNode.id) : null;
  const path = outcome === "loop" ? loopPath(fromNode) : bezier;
  const showsArrow =
    outcome === "connect" || outcome === "new" || outcome === "loop";

  return (
    <g className={`connection-preview connection-preview-${outcome}`}>
      {/* The preview has the colour of a selected relation, so it uses the
          selected arrowhead. */}
      <path
        d={path}
        className="connection-preview-path"
        markerEnd={
          showsArrow ? `url(#${markerId("arrow", "selected")})` : undefined
        }
      />
      {outcome === "new" && (
        <g className="connection-preview-ghost">
          <rect
            x={to.x - NEW_NODE.width / 2}
            y={to.y}
            width={NEW_NODE.width}
            height={NEW_NODE.height}
            rx={10}
          />
          <text x={to.x} y={to.y + NEW_NODE.height / 2}>
            {newLabel}
          </text>
        </g>
      )}
    </g>
  );
}
