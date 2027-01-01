import { BaseEdge, EdgeLabelRenderer, useReactFlow } from "@xyflow/react";
import { useEffect, useId, useRef } from "react";
import { RELATIONS } from "./relationStyles";
import { relationText } from "../../domain/geometry/drawnGeometry";
import { routePath } from "../../domain/geometry/routePath";
import { ChangeButtons } from "./ChangeButtons";
import { useDoubleClick } from "./useDoubleClick";
import { useReconnectDrag } from "./useReconnectDrag";

/**
 * Style of a mindmap branch, thick near the root and thinner further out, in its section's color
 * (if any)
 *
 * A selected or changed branch keeps the color that shows it.
 *
 * @param {Object} data Data of the edge
 * @returns {Object|undefined}
 */
function branchStyle(data) {
  if (data.relation !== "branch") return undefined;
  const width = BRANCH_WIDTHS[data.depth] ?? BRANCH_WIDTHS.deeper;
  const isMarked = data.selected || data.mark;
  return {
    strokeWidth: width,
    strokeLinecap: "round",
    ...(data.stroke && !isMarked && { stroke: data.stroke }),
  };
}

// Width of a mindmap branch by the depth of the idea it leads to.
const BRANCH_WIDTHS = { 1: 9, 2: 5, 3: 3.5, deeper: 2.5 };

// Relations that have no label.
const UNLABELED_RELATIONS = new Set(["noteLink", "branch"]);

/**
 * Class name of a relation's line for a relation style
 *
 * @param {Object} style Relation style
 * @returns {string}
 */
function lineClassName({ dashed, thick }) {
  return [
    "relation-edge",
    dashed && "relation-dashed",
    thick && "relation-thick",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Colour of a relation's marker: selected, added, removed, or the relation colour
 *
 * @param {Object} data Data of the edge
 * @returns {string|undefined}
 */
function markerTone(data) {
  if (data.selected) return "selected";
  if (data.mark === "removed") return "removed";
  if (data.mark) return "added";
  return undefined;
}

/**
 * How far the base version of a changed relation is drawn beside it, across the line's direction
 *
 * @param {Object[]} points Points of the relation's route
 * @returns {{x: number, y: number}}
 */
function besideOffset(points) {
  const BESIDE = 6;
  const first = points[0];
  const last = points.at(-1);
  const length = Math.hypot(last.x - first.x, last.y - first.y) || 1;
  return {
    x: (-(last.y - first.y) / length) * BESIDE,
    y: ((last.x - first.x) / length) * BESIDE,
  };
}

/**
 * Base version of a changed relation, drawn in red beside it with its own line and marker
 *
 * @param {Object} props
 * @param {string} props.path SVG path of the relation
 * @param {Object[]} props.points Points of the relation's route
 * @param {string} props.relation Relation before the change
 * @returns {JSX.Element}
 */
function RelationBefore({ path, points, relation }) {
  const style = RELATIONS[relation] ?? {};
  const offset = besideOffset(points);
  return (
    <path
      d={path}
      className={`${lineClassName(style)} relation-edge-before`}
      transform={`translate(${offset.x} ${offset.y})`}
      markerEnd={
        style.marker ? `url(#${markerId(style.marker, "removed")})` : undefined
      }
      fill="none"
    />
  );
}

/**
 * Where the multiplicity at one end of a relation is written, a little way along the line from
 * that end, and to one side of it
 *
 * @param {Object[]} points Points of the relation's route, from the end the multiplicity is at
 * @returns {{x: number, y: number}}
 */
function multiplicityPos(points) {
  const ALONG = 22;
  const BESIDE = 10;
  const [end, next] = points;
  const length = Math.hypot(next.x - end.x, next.y - end.y) || 1;
  const dx = (next.x - end.x) / length;
  const dy = (next.y - end.y) / length;
  return {
    x: end.x + dx * ALONG - dy * BESIDE,
    y: end.y + dy * ALONG + dx * BESIDE,
  };
}

/**
 * Multiplicities at the ends of a relation (if any), such as 1 and 0..*
 *
 * @param {Object} props
 * @param {Object} props.data Data of the edge
 * @returns {JSX.Element|null}
 */
export function Multiplicities({ data }) {
  const ends = [
    [data.sourceMultiplicity, data.points, "source"],
    [data.targetMultiplicity, [...data.points].reverse(), "target"],
  ].filter(([text]) => text);
  if (ends.length === 0 || data.points.length < 2) return null;
  return (
    <>
      {ends.map(([text, points, end], i) => {
        const pos = multiplicityPos(points);
        return (
          <div
            key={i}
            className="relation-edge-multiplicity"
            data-end={end}
            style={{
              transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px)`,
            }}
          >
            {text}
          </div>
        );
      })}
    </>
  );
}

/**
 * Line and markers of a relation
 *
 * @param {Object} props
 * @param {string} props.id Id of the line
 * @param {string} props.path SVG path of the relation
 * @param {Object} props.data Data of the edge
 * @param {Object} props.style Relation style
 * @param {string} [props.prefix] Prefix for markers shared by this diagram
 * @returns {JSX.Element}
 */
export function RelationLine({ id, path, data, style, prefix = "" }) {
  const className = [
    lineClassName(style),
    data.selected && "relation-edge-selected",
  ]
    .filter(Boolean)
    .join(" ");
  // A relation with a color of its own has its own marker in that color.
  const ownMarkerId = `${prefix}relation-marker-${useId().replace(/\W/g, "")}`;
  const lineColor = ownLineColor(data);
  const markerUrl = (name) =>
    `url(#${lineColor ? `${ownMarkerId}-${name}` : prefix + markerId(name, markerTone(data))})`;
  const { marker } = style;
  // A relation with a marker at both ends draws its source relation's marker at its start.
  const startMarker = RELATIONS[data.sourceRelation]?.marker;
  return (
    <>
      {lineColor && (
        <defs>
          {[...new Set([marker, startMarker].filter(Boolean))].map((name) => (
            <RelationMarker
              key={name}
              shape={MARKERS.find((m) => m.name === name)}
              id={`${ownMarkerId}-${name}`}
              style={{ fill: lineColor }}
            />
          ))}
        </defs>
      )}
      <BaseEdge
        id={id}
        path={path}
        className={className}
        markerEnd={marker ? markerUrl(marker) : undefined}
        markerStart={startMarker ? markerUrl(startMarker) : undefined}
        style={lineColor ? { stroke: lineColor } : branchStyle(data)}
        interactionWidth={data.editing || prefix ? 0 : undefined}
      />
    </>
  );
}

/**
 * Color a relation has of its own (if any)
 *
 * A selected or changed relation keeps the color that shows it.
 *
 * @param {Object} data Data of the edge
 * @returns {string|null}
 */
function ownLineColor(data) {
  return data.selected || data.mark ? null : (data.lineColor ?? null);
}

/**
 * Creates the edge component for a relation style
 *
 * @param {Object} style Relation style
 * @param {string} [style.marker] Marker at the target end (if any)
 * @param {boolean} [style.dashed] Whether the line is dashed
 * @param {boolean} [style.thick] Whether the line is thick
 * @returns {Function} Edge component
 */
function relationEdge(style) {
  return function RelationEdge({ id, source, target, data }) {
    const inputRef = useRef(null);
    const editingLabel = data.labelEditing;
    // A note's link to its class and a mindmap's branch have no label.
    const takesLabel = data.editing && !UNLABELED_RELATIONS.has(data.relation);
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
      () => takesLabel && data.startRename(),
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

    const relationBefore = data.before?.relation;
    const labelBefore = data.before ? (data.before.label ?? "") : undefined;
    const hasNewLabel =
      labelBefore !== undefined && labelBefore !== (data.label ?? "");
    const { label: shownLabel, technology } = data.text;
    const technologyBefore =
      data.before && relationText(data.before).technology;
    const hasNewTechnology = !!data.before && technologyBefore !== technology;
    const showsLabel =
      shownLabel || technology || hasNewLabel || hasNewTechnology;

    return (
      <>
        {relationBefore && relationBefore !== data.relation && (
          <RelationBefore
            path={path}
            points={data.points}
            relation={relationBefore}
          />
        )}
        <RelationLine id={id} path={path} data={data} style={style} />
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
        <EdgeLabelRenderer>
          <Multiplicities data={data} />
        </EdgeLabelRenderer>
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
                if (event.key === "Enter" && !event.shiftKey)
                  event.target.blur();
                if (event.key === "Escape") data.cancelRename();
              }}
              onBlur={(event) => {
                data.commitRename(event.target.value);
              }}
            />
          </EdgeLabelRenderer>
        ) : (
          (showsLabel || takesLabel || data.reviewActions) && (
            <EdgeLabelRenderer>
              <div
                className={[
                  "relation-edge-label",
                  !showsLabel && takesLabel && "relation-edge-label-empty",
                  data.entering && "relation-edge-label-entering",
                  data.mark && `relation-edge-label-diff-${data.mark}`,
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  ...labelStyle,
                  pointerEvents:
                    takesLabel || data.reviewActions ? "all" : "none",
                  ...(data.textColor && { color: data.textColor }),
                }}
                title={data.description ?? undefined}
                onClick={handleLabelClick}
              >
                {hasNewLabel && labelBefore && (
                  <span className="relation-edge-label-before">
                    {labelBefore}
                  </span>
                )}
                {shownLabel || (takesLabel && !technology ? "+ Label" : "")}
                {hasNewTechnology && technologyBefore && (
                  <span className="relation-edge-technology relation-edge-label-before">
                    {technologyBefore}
                  </span>
                )}
                {technology && (
                  <span className="relation-edge-technology">{technology}</span>
                )}
                {data.reviewActions && (
                  <ChangeButtons actions={data.reviewActions} />
                )}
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
  {
    name: "circle",
    width: 12,
    height: 12,
    refX: 11,
    refY: 6,
    look: "hollow",
    d: "M1,6 a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0 z",
  },
];

/**
 * SVG definition of a relation marker
 *
 * @param {Object} props
 * @param {Object} props.shape Marker shape
 * @param {string} props.id Id of the marker
 * @param {string} [props.tone] Colour of the marker, the relation colour without it
 * @param {Object} [props.style] Style of the marker's path (if any)
 * @returns {JSX.Element}
 */
function RelationMarker({ shape, id, tone, style }) {
  const { width, height, refX, refY, look, d } = shape;
  return (
    <marker
      id={id}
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
          tone
            ? `relation-marker-${look} relation-marker-${tone}`
            : `relation-marker-${look}`
        }
        style={style}
        d={d}
      />
    </marker>
  );
}

/**
 * Id of the SVG marker for a marker shape
 *
 * An SVG marker can't take its colour from the line using it, so each shape has a marker in the
 * relation colour and one in each other colour a relation can have.
 *
 * @param {string} name Marker shape
 * @param {string} [tone] Colour of the marker, `selected`, `added` or `removed`, the relation colour without it
 * @returns {string}
 */
export function markerId(name, tone) {
  return tone ? `relation-${name}-${tone}` : `relation-${name}`;
}

// Colours a marker can have besides the relation colour.
const MARKER_TONES = [undefined, "selected", "added", "removed"];

/**
 * SVG definitions of every relation marker, in every colour a relation can have
 *
 * @param {Object} props
 * @param {string} [props.prefix] Prefix for markers shared by this diagram
 * @returns {JSX.Element}
 */
export function RelationMarkers({ prefix = "" } = {}) {
  return (
    <svg className="relation-markers" aria-hidden="true">
      <defs>
        {MARKERS.flatMap((shape) =>
          (prefix ? [undefined] : MARKER_TONES).map((tone) => (
            <RelationMarker
              key={markerId(shape.name, tone)}
              shape={shape}
              id={prefix + markerId(shape.name, tone)}
              tone={tone}
            />
          )),
        )}
      </defs>
    </svg>
  );
}
