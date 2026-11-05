import { BaseEdge, EdgeLabelRenderer, useReactFlow } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { RELATIONS } from "./relationStyles";
import { routePath } from "../../domain/geometry/routePath";
import { useDoubleClick } from "./useDoubleClick";
import { useReconnectDrag } from "./useReconnectDrag";

/**
 * Creates the edge component for a relation style
 *
 * @param {Object} style Relation style
 * @param {string} [style.marker] Marker at the target end (if any)
 * @param {boolean} [style.dashed] Whether the line is dashed
 * @param {boolean} [style.thick] Whether the line is thick
 * @returns {Function} Edge component
 */
function relationEdge({ marker, dashed, thick }) {
  const baseClassName = [
    "relation-edge",
    dashed && "relation-dashed",
    thick && "relation-thick",
  ]
    .filter(Boolean)
    .join(" ");

  return function RelationEdge({ id, source, target, data }) {
    const inputRef = useRef(null);
    const editingLabel = data.labelEditing;
    const className = [baseClassName, data.selected && "relation-edge-selected"]
      .filter(Boolean)
      .join(" ");
    const markerEnd = marker
      ? `url(#${markerId(marker, data.selected)})`
      : undefined;
    // Where the label sits, or its placeholder in an editable diagram.
    const anchor = data.labelPos;
    const labelStyle = {
      transform: `translate(-50%, -50%) translate(${anchor.x}px, ${anchor.y}px)`,
    };

    // React Flow's pane stops a click outside the input from blurring it, so the label is committed
    // when the edge is deselected.
    useEffect(() => {
      if (data.selected || !editingLabel) return;
      data.commitRename(inputRef.current?.value ?? "");
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.selected]);

    const handleLabelClick = useDoubleClick(
      id,
      () => data.editing && data.startRename(),
    );
    const { screenToFlowPosition } = useReactFlow();
    const startEndDrag = useReconnectDrag({
      edgeId: id,
      source,
      target,
      onStart: () => data.reconnect.send({ type: "start" }),
      onEnd: () => data.reconnect.send({ type: "end" }),
      onReconnect: (_, nextSource, nextTarget) =>
        data.reconnect.send({
          type: "drop",
          source: nextSource,
          target: nextTarget,
        }),
    });

    // Hidden while one of its ends is being dragged, like React Flow's own reconnect. The connection
    // line stands in for it.
    if (data.moving) return null;

    const path = routePath(data.points, data.curve);

    return (
      <>
        <BaseEdge
          id={id}
          path={path}
          className={className}
          markerEnd={markerEnd}
          interactionWidth={data.editing ? 0 : undefined}
        />
        {data.editing && (
          // Wide invisible copy of the line that picks up its nearer end on press. It replaces the
          // interaction path of BaseEdge, so a click on it still selects the relation.
          <path
            d={path}
            className="relation-edge-grab nopan"
            onMouseDown={(event) => {
              const point = screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
              });
              const pressed = data.reconnect.send({
                type: "grab",
                edge: id,
                points: data.points,
                point,
              });
              startEndDrag(pressed.end)(event);
            }}
          />
        )}
        {editingLabel ? (
          <EdgeLabelRenderer>
            <input
              ref={inputRef}
              className="relation-edge-label-input nodrag nopan"
              style={labelStyle}
              defaultValue={data.label ?? ""}
              autoFocus
              onFocus={(event) => event.target.select()}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.target.blur();
              }}
              onBlur={(event) => {
                data.commitRename(event.target.value);
              }}
            />
          </EdgeLabelRenderer>
        ) : (
          (data.label || data.editing) && (
            <EdgeLabelRenderer>
              <div
                className={[
                  "relation-edge-label",
                  !data.label && "relation-edge-label-empty",
                  data.entering && "relation-edge-label-entering",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  ...labelStyle,
                  pointerEvents: data.editing ? "all" : "none",
                }}
                onClick={handleLabelClick}
              >
                {data.label || "+ Label"}
              </div>
            </EdgeLabelRenderer>
          )
        )}
      </>
    );
  };
}

// Edge components for every relation, by relation name.
export const relationEdgeTypes = Object.fromEntries(
  Object.entries(RELATIONS).map(([relation, def]) => [
    relation,
    relationEdge(def),
  ]),
);

// Marker shapes at the end of relations. The tips sit exactly on the end point of the edge, so
// arrows touch the border of the node.
const MARKERS = [
  {
    name: "arrow",
    width: 10,
    height: 10,
    refX: 10,
    refY: 5,
    look: "solid",
    d: "M0,1 L10,5 L0,9 z",
  },
  {
    name: "triangle",
    width: 14,
    height: 14,
    refX: 13,
    refY: 7,
    look: "hollow",
    d: "M1,1 L13,7 L1,13 z",
  },
  {
    name: "diamond",
    width: 18,
    height: 10,
    refX: 17,
    refY: 5,
    look: "hollow",
    d: "M1,5 L9,1 L17,5 L9,9 z",
  },
  {
    name: "diamond-filled",
    width: 18,
    height: 10,
    refX: 17,
    refY: 5,
    look: "solid",
    d: "M1,5 L9,1 L17,5 L9,9 z",
  },
];

/**
 * Id of the SVG marker for a marker shape
 *
 * An SVG marker can't take its colour from the line using it, so each shape has a marker in the
 * relation colour and one in the selected colour.
 *
 * @param {string} name Marker shape
 * @param {boolean} selected Whether the relation is selected
 * @returns {string}
 */
export function markerId(name, selected) {
  return selected ? `relation-${name}-selected` : `relation-${name}`;
}

/**
 * SVG definitions of every relation marker, in the relation colour and the selected colour
 *
 * @returns {JSX.Element}
 */
export function RelationMarkers() {
  return (
    <svg className="relation-markers" aria-hidden="true">
      <defs>
        {MARKERS.flatMap(({ name, width, height, refX, refY, look, d }) =>
          [false, true].map((selected) => (
            <marker
              key={markerId(name, selected)}
              id={markerId(name, selected)}
              viewBox={`0 0 ${width} ${height}`}
              refX={refX}
              refY={refY}
              markerWidth={width}
              markerHeight={height}
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path
                className={
                  selected
                    ? `relation-marker-${look} relation-marker-selected`
                    : `relation-marker-${look}`
                }
                d={d}
              />
            </marker>
          )),
        )}
      </defs>
    </svg>
  );
}
