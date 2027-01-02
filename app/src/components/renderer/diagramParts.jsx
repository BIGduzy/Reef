import { useViewport, useViewportStore } from "@xyflow/react";
import { boundaryLines } from "../../domain/c4";
import { relationText } from "../../domain/geometry/drawnGeometry";
import { isRenaming } from "../../editing/gestures/inlineRename";
import { ChangeButtons } from "./ChangeButtons";
import { InPlaceField } from "./ClassBox";
import { useDoubleClick } from "./useDoubleClick";

// Height of the title above a diagram, and the room between it and the diagram.
const TITLE_HEIGHT = 28;
const TITLE_GAP = 16;

// Id of the title of a diagram, which a rename of the title is for.
export const TITLE_ID = "diagram-title";

/**
 * Keep a proposed title and its buttons readable even at overview zoom.
 * @param {Object} props
 * @param {Object} props.change Title and review actions
 * @returns {JSX.Element}
 */
function TitleChange({ change: { before, after, actions } }) {
  const { zoom } = useViewport();
  const width = useViewportStore((state) => state.width);
  return (
    <div className="diagram-title">
      <div
        className="diagram-title-diff"
        style={{
          transform: `scale(${1 / zoom})`,
          maxWidth: Math.max(100, width - 32),
        }}
      >
        <span>
          {before && <del title={before}>{before}</del>}
          {after && <ins title={after}>{after}</ins>}
        </span>
        {actions && <ChangeButtons actions={actions} />}
      </div>
    </div>
  );
}

/**
 * Title of a diagram, drawn above it
 *
 * Double-clicking the title edits it when it can be. A diagram without a title has a placeholder
 * then, which a click edits.
 *
 * @param {Object} props
 * @param {string} props.id Id of the title
 * @param {Object} props.data
 * @param {string|null} props.data.title Title of the diagram (if any)
 * @param {string|null} props.data.ownTitle Title in the diagram itself (if any), which is what is
 * edited. The one in the front matter is shown without it.
 * @param {Object} [props.data.change] Proposed title and optional review actions
 * @param {boolean} props.data.editable Whether the title can be edited
 * @param {boolean} props.data.renaming Whether the title is being edited
 * @param {() => void} props.data.startRename Starts editing the title
 * @param {(value: string) => void} props.data.commitRename Sets the edited title
 * @param {() => void} props.data.cancelRename Stops editing the title without a change
 * @returns {JSX.Element}
 */
export function DiagramTitle({ id, data }) {
  const onDoubleClick = useDoubleClick(id, data.startRename);
  if (data.renaming)
    return (
      <div className="diagram-title">
        <InPlaceField
          value={data.ownTitle ?? ""}
          className="diagram-title-field"
          onCommit={data.commitRename}
          onCancel={data.cancelRename}
        />
      </div>
    );
  if (data.change) return <TitleChange change={data.change} />;
  if (!data.editable) return <div className="diagram-title">{data.title}</div>;
  return (
    <div className="diagram-title">
      <span
        className={`diagram-title-editable nopan${data.title ? "" : " diagram-title-empty"}`}
        onClick={data.title ? onDoubleClick : data.startRename}
      >
        {data.title || "+ Title"}
      </span>
    </div>
  );
}

/**
 * Title of the diagram (if any), centered above everything in it
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Drawn model with node and subgraph boxes
 * @param {Object} [editing] Editor features (if any)
 * @param {Object} [rename] Inline rename gesture (if the title can be edited)
 * @param {Object} [changes] Changes drawn on the incoming diagram
 * @returns {Object[]}
 */
export function titleNodes(graph, drawnModel, editing, rename, changes) {
  const change = changes?.title;
  const height =
    change?.before && change.after ? TITLE_HEIGHT * 2 : TITLE_HEIGHT;
  const editable = !!editing?.rules?.editsTitle && graph.can?.title !== false;
  const boxes = [...drawnModel.nodes, ...(drawnModel.subgraphs ?? [])];
  if ((!graph.title && !editable && !change) || boxes.length === 0) return [];
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const width = right - left;
  return [
    {
      id: TITLE_ID,
      type: "diagramTitle",
      position: { x: left, y: top - height - TITLE_GAP },
      data: {
        change: change && {
          ...change,
          actions: changes.actionsFor("title", change.view),
        },
        title: graph.title ?? null,
        ownTitle: graph.textTitle ?? null,
        editable,
        renaming: !!rename && isRenaming(rename.current, "title", TITLE_ID),
        startRename: () =>
          rename.send({
            type: "open",
            target: { kind: "title", id: TITLE_ID },
          }),
        commitRename: (value) => rename.send({ type: "commit", value }),
        cancelRename: () => rename.send({ type: "cancel" }),
      },
      selectable: false,
      draggable: false,
      connectable: false,
      focusable: false,
      style: { width, height, pointerEvents: "none" },
      measured: { width, height },
    },
  ];
}

/**
 * Style a node is drawn with, from the default class, its own class and its own style, in that order
 *
 * @param {Object} node Node of the graph
 * @param {Object[]} [classDefs] Classes defined in the diagram (if any)
 * @returns {Object|null}
 */
export function drawnStyle(node, classDefs = []) {
  const styleOf = (name) =>
    name ? classDefs.find((c) => c.name === name)?.style : null;
  const style = {
    ...styleOf("default"),
    ...styleOf(node.className),
    ...node.style,
  };
  return Object.keys(style).length > 0 ? style : null;
}

/**
 * How many subgraphs a subgraph is in
 *
 * @param {Object[]} subgraphs Subgraphs of the graph model
 * @param {Object} subgraph Subgraph to count for
 * @returns {number}
 */
export function subgraphDepth(subgraphs, subgraph) {
  const parent = subgraphs.find((s) => s.id === subgraph.parent);
  return parent ? 1 + subgraphDepth(subgraphs, parent) : 0;
}

/**
 * What a subgraph shows, its title, style and direction, and the lines of a C4 boundary
 *
 * @param {Object} subgraph Subgraph of the graph
 * @param {Object[]} [classDefs] Classes defined in the diagram (if any)
 * @returns {Object}
 */
export function subgraphParts(subgraph, classDefs) {
  return {
    label: subgraph.label,
    style: drawnStyle(subgraph, classDefs),
    direction: subgraph.direction ?? null,
    lines: boundaryLines(subgraph),
    isBoundary: !!subgraph.boundary,
  };
}

/**
 * What a relation shows, its text, colors, line and multiplicities
 *
 * @param {Object} edge Edge of the graph
 * @returns {Object}
 */
export function relationParts(edge) {
  return {
    label: edge.label,
    text: relationText(edge),
    description: edge.description ?? null,
    lineColor: edge.relationStyle?.lineColor ?? null,
    textColor: edge.relationStyle?.textColor ?? null,
    relation: edge.relation,
    sourceRelation: edge.sourceRelation ?? null,
    stroke: edge.stroke ?? null,
    depth: edge.depth ?? null,
    sourceMultiplicity: edge.sourceMultiplicity ?? null,
    targetMultiplicity: edge.targetMultiplicity ?? null,
  };
}
