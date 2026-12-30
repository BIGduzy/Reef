import { Background, Panel, ReactFlow, useConnection } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DRAG_THRESHOLD,
  hasLeftOrigin,
} from "../../editing/gestures/createRelation";
import { isRenaming } from "../../editing/gestures/inlineRename";
import {
  canConnect,
  canTakeEdge,
  withoutEdge,
} from "../../editing/rules/canConnect";
import { canSetNodeType } from "../../editing/rules/canSetNodeType";
import {
  selectionAfterEdgeDelete,
  selectionAfterNodeDelete,
} from "../../editing/selection";
import { isOwnChange } from "../../domain/diff";
import { dropLanding, innermostBoxAt } from "../../domain/geometry/navigation";
import { NODE_TYPES } from "../../domain/flowchart";
import { isStartOrEnd, STATE_NODE_TYPES } from "../../domain/stateDiagram";
import { MIN_ZOOM } from "./viewport";
import { drawnRoutes, drawnSizes } from "../../domain/geometry/drawnGeometry";
import { useLayoutTransition } from "./useLayoutTransition";
import { Legend } from "../ui/Legend";
import { ConnectionPreview } from "./ConnectionPreview";
import { FitViewControl } from "./FitViewControl";
import { GraphNode, NodeBefore } from "./GraphNode";
import { SubgraphBox } from "./SubgraphBox";
import { RelationMarkers, relationEdgeTypes } from "./RelationEdges";
import { useCreateRelation } from "./useCreateRelation";
import { useInlineRename } from "./useInlineRename";
import { useKeyboardEditing } from "./useKeyboardEditing";
import { SelectionFollower } from "./SelectionFollower";
import { RelationPicker } from "./RelationPicker";
import { MoveLanding, NodeMover } from "./NodeMover";
import { KeyboardShortcuts } from "../ui/KeyboardShortcuts";
import { Button } from "../ui/Button";
import { applyEditToGraph } from "../../editing/applyEditToGraph";
import { newNodeCommand } from "../../editing/diagramEditing";
import { nextSubgraphId } from "../../editing/subgraphEdits";
import { useReconnectRelation } from "./useReconnectRelation";
import { CameraFollower, useSharedCamera } from "./viewportSync";

const nodeTypes = {
  graphNode: GraphNode,
  nodeBefore: NodeBefore,
  subgraph: SubgraphBox,
  diagramTitle: DiagramTitle,
};

// Height of the title above a diagram, and the room between it and the diagram.
const TITLE_HEIGHT = 28;
const TITLE_GAP = 16;

/**
 * Title of a diagram, drawn above it
 *
 * @param {Object} props
 * @param {Object} props.data Title of the diagram
 * @returns {JSX.Element}
 */
function DiagramTitle({ data }) {
  return <div className="diagram-title">{data.title}</div>;
}

/**
 * Title of the diagram (if any), centered above everything in it
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Drawn model with node and subgraph boxes
 * @returns {Object[]}
 */
function titleNodes(graph, drawnModel) {
  const boxes = [...drawnModel.nodes, ...(drawnModel.subgraphs ?? [])];
  if (!graph.title || boxes.length === 0) return [];
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const width = right - left;
  return [
    {
      id: "diagram-title",
      type: "diagramTitle",
      position: { x: left, y: top - TITLE_HEIGHT - TITLE_GAP },
      data: { title: graph.title },
      selectable: false,
      draggable: false,
      connectable: false,
      focusable: false,
      style: { width, height: TITLE_HEIGHT, pointerEvents: "none" },
      measured: { width, height: TITLE_HEIGHT },
    },
  ];
}

// How far the base version of a changed node sits up and to the left of the node, so its outline
// stays visible next to the node's own.
const BEFORE_OFFSET = 8;

/**
 * Calls onLeave once the drag in progress has left the node it started from
 *
 * @param {Object} props
 * @param {() => void} props.onLeave Called when the pointer leaves the node the drag started from
 * @returns {null}
 */
function OriginLeaveWatcher({ onLeave }) {
  const hasLeft = useConnection(
    (connection) =>
      connection.inProgress &&
      connection.toNode?.id !== connection.fromNode?.id,
  );
  useEffect(() => {
    if (hasLeft) onLeave();
  }, [hasLeft, onLeave]);
  return null;
}

/**
 * Class name that shows a node, edge or subgraph as added, removed or changed
 *
 * @param {string} [mark] Mark of the item (if any)
 * @returns {string|undefined}
 */
function diffClassName(mark) {
  return mark ? `diff-${mark}` : undefined;
}

/**
 * Style a node is drawn with, from the default class, its own class and its own style, in that order
 *
 * @param {Object} node Node of the graph
 * @param {Object[]} [classDefs] Classes defined in the diagram (if any)
 * @returns {Object|null}
 */
function drawnStyle(node, classDefs = []) {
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
 * Part of a class box being edited (if any), its name, attributes or methods
 *
 * @param {Object} rename Inline rename gesture state
 * @param {string} id Id of the node
 * @returns {string|null}
 */
function editingPartOf(rename, id) {
  if (rename.state !== "renaming" || rename.target.id !== id) return null;
  if (rename.target.kind === "node") return "name";
  if (rename.target.kind === "members") return rename.target.part;
  return null;
}

/**
 * Accepts one marked change of a diff (if it can be accepted on its own)
 *
 * An edge that comes or goes with one of its nodes is accepted with that node.
 *
 * @param {Object} [changes] Differences shown on the graph (if any)
 * @param {string} kind Kind of the item, `node`, `edge` or `subgraph`
 * @param {string} id Id of the item
 * @returns {(() => void)|undefined}
 */
function acceptFor(changes, kind, id) {
  if (!changes?.onAccept || !isOwnChange(changes, { kind, id }))
    return undefined;
  return () => changes.onAccept({ kind, id });
}

/**
 * Graph without the nodes, edges and subgraphs a diff marks as removed
 *
 * Removed items are only shown, so edits and their rules work on the rest.
 *
 * @param {Object} graph Graph model that holds both versions of a diff
 * @param {Object} [changes] Differences shown on the graph (if any)
 * @returns {Object}
 */
function withoutRemoved(graph, changes) {
  if (!changes) return graph;
  const isKept = (marks) => (item) => marks.get(item.id) !== "removed";
  return {
    ...graph,
    nodes: graph.nodes.filter(isKept(changes.marks.nodes)),
    edges: graph.edges.filter(isKept(changes.marks.edges)),
    subgraphs: (graph.subgraphs ?? []).filter(isKept(changes.marks.subgraphs)),
  };
}

/**
 * React Flow nodes for what changed about each changed node, drawn over the node
 *
 * A node type that changed is drawn as an outline of the base version, at its own size and centered on
 * the node, moved up and to the left so it stays visible next to the node's own outline. A label
 * that changed is shown above the node.
 *
 * @param {Object} graph Diagram's graph model
 * @param {Map<string, Object>} layoutById Position and size of each node as drawn
 * @param {Object} [changes] Differences shown on the graph (if any)
 * @returns {Object[]}
 */
function beforeNodes(graph, layoutById, changes) {
  if (!changes) return [];
  return graph.nodes.flatMap((n) => {
    const before = changes.before.nodes.get(n.id);
    if (!before) return [];
    const changed = changes.parts.nodes.get(n.id);
    if (!changed.type && !changed.label) return [];
    const box = layoutById.get(n.id);
    // Only an outline of another node type needs its own size and room beside the node.
    const { width, height } = changed.type
      ? drawnSizes({ nodes: [before], edges: [] }).nodes.get(before.id)
      : box;
    const offset = changed.type ? BEFORE_OFFSET : 0;
    return [
      {
        id: `before:${n.id}`,
        type: "nodeBefore",
        position: {
          x: box.x + (box.width - width) / 2 - offset,
          y: box.y + (box.height - height) / 2 - offset,
        },
        data: {
          label: before.label,
          type: before.type,
          width,
          height,
          changed,
        },
        zIndex: 1,
        selectable: false,
        draggable: false,
        connectable: false,
        focusable: false,
        style: { width, height, pointerEvents: "none" },
        measured: { width, height },
      },
    ];
  });
}

/**
 * How many subgraphs a subgraph is in
 *
 * @param {Object[]} subgraphs Subgraphs of the graph model
 * @param {Object} subgraph Subgraph to count for
 * @returns {number}
 */
function subgraphDepth(subgraphs, subgraph) {
  const parent = subgraphs.find((s) => s.id === subgraph.parent);
  return parent ? 1 + subgraphDepth(subgraphs, parent) : 0;
}

/**
 * React Flow nodes for the boxes around subgraphs
 *
 * The boxes are drawn below every node, nested boxes above the boxes they're in. They let the
 * pointer through, except in a diagram whose subgraphs can be edited, where a click on a box selects
 * its subgraph.
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Positions of the subgraph boxes as drawn
 * @param {Object} [changes] Differences shown on the graph (if any)
 * @param {Object} context Editor features (if any), the selection, the rename gesture and a
 * function that selects
 * @returns {Object[]}
 */
function subgraphNodes(
  graph,
  drawnModel,
  changes,
  { editing, open, rename, select },
) {
  const canEdit = !!editing?.rules?.editsSubgraphs;
  const subgraphs = graph.subgraphs ?? [];
  const boxById = new Map((drawnModel.subgraphs ?? []).map((s) => [s.id, s]));
  return subgraphs
    .filter((subgraph) => boxById.has(subgraph.id))
    .map((subgraph) => {
      const { x, y, width, height } = boxById.get(subgraph.id);
      return {
        id: subgraph.id,
        type: "subgraph",
        position: { x, y },
        className:
          [
            diffClassName(changes?.marks.subgraphs.get(subgraph.id)),
            open?.kind === "subgraph" &&
              open.id === subgraph.id &&
              "subgraph-wrapper-selected",
          ]
            .filter(Boolean)
            .join(" ") || undefined,
        data: {
          label: subgraph.label,
          labelBefore: changes?.before.subgraphs.get(subgraph.id)?.label,
          accept: acceptFor(changes, "subgraph", subgraph.id),
          style: drawnStyle(subgraph, graph.classDefs),
          direction: subgraph.direction ?? null,
          // A removed subgraph in a diff can't be edited.
          editable:
            canEdit && changes?.marks.subgraphs.get(subgraph.id) !== "removed",
          selected: open?.kind === "subgraph" && open.id === subgraph.id,
          renaming: isRenaming(rename.current, "subgraph", subgraph.id),
          // A concurrent region of a composite state is part of it, so clicking it selects the
          // composite state, and it has no title to rename.
          select: () =>
            select({
              kind: "subgraph",
              id: subgraph.isRegion ? subgraph.parent : subgraph.id,
            }),
          startRename: () =>
            !subgraph.isRegion &&
            rename.send({
              type: "open",
              target: { kind: "subgraph", id: subgraph.id },
            }),
          commitRename: (value) => rename.send({ type: "commit", value }),
          cancelRename: () => rename.send({ type: "cancel" }),
        },
        zIndex: subgraphDepth(subgraphs, subgraph) - 100,
        selectable: false,
        draggable: false,
        connectable: false,
        focusable: false,
        style: { width, height, pointerEvents: "none" },
        measured: { width, height },
      };
    });
}

/**
 * Builds React Flow nodes and edges from the graph model and the drawn model
 *
 * Editor features and gesture state are passed to every node and edge as data. With differences,
 * each item gets its mark and each changed item its base version. Removed items can't be edited.
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Positions of the nodes and routes of the edges as drawn
 * @param {Object} entering Nodes and edges that are fading in
 * @param {Object} [editing] Editor features (if any)
 * @param {Object} [open] Selected node, edge or subgraph (if any)
 * @param {Object} rename Inline rename gesture
 * @param {string} [movingEdgeId] Edge whose end is being moved (if any)
 * @param {Object} reconnect Gesture for moving the end of a relation
 * @param {Object} [changes] Differences shown on the graph (if any)
 * @param {(item: Object|null) => void} select Selects a node, edge or subgraph, or nothing
 * @returns {{nodes: Object[], edges: Object[]}}
 */
function toFlow(
  graph,
  drawnModel,
  entering,
  editing,
  open,
  rename,
  movingEdgeId,
  reconnect,
  changes,
  select,
) {
  const capacityModel = withoutEdge(
    withoutRemoved(graph, changes),
    movingEdgeId,
  );
  const layoutById = new Map(drawnModel.nodes.map((n) => [n.id, n]));
  const routeById = new Map(drawnModel.edges.map((e) => [e.id, e]));

  const nodes = graph.nodes.map((n) => {
    const { x, y, width, height } = layoutById.get(n.id);
    const mark = changes?.marks.nodes.get(n.id);
    const isRemoved = mark === "removed";
    // The selection ring goes on React Flow's node wrapper, because a diamond's clip-path hides
    // anything drawn around the node itself.
    return {
      id: n.id,
      type: "graphNode",
      position: { x, y },
      className:
        [
          (n.type === NODE_TYPES.Decision ||
            n.type === STATE_NODE_TYPES.Choice) &&
            "graph-node-wrapper-diamond",
          isStartOrEnd(n) && "graph-node-wrapper-round",
          n.type === NODE_TYPES.Terminator && "graph-node-wrapper-stadium",
          open?.kind === "node" &&
            open.id === n.id &&
            "graph-node-wrapper-selected",
          diffClassName(mark),
        ]
          .filter(Boolean)
          .join(" ") || undefined,
      data: {
        label: n.label,
        core: n.core,
        type: n.type,
        role: n.role,
        style: drawnStyle(n, graph.classDefs),
        editing: isRemoved ? undefined : editing,
        selected: open?.kind === "node" && open.id === n.id,
        // Rename state is kept outside the node, because React Flow remounts nodes when the
        // selection changes.
        renaming: isRenaming(rename.current, "node", n.id),
        startRename: () =>
          rename.send({ type: "open", target: { kind: "node", id: n.id } }),
        // A class box edits its name, attributes or methods in place.
        annotations: n.annotations,
        generic: n.generic,
        attributes: n.attributes,
        methods: n.methods,
        memberDiff: n.memberDiff,
        hidesEmptyMembers: n.hidesEmptyMembers,
        icon: n.icon ?? null,
        editingPart: editingPartOf(rename.current, n.id),
        startEditMembers: (part) =>
          rename.send({
            type: "open",
            target: { kind: "members", id: n.id, part },
          }),
        commitRename: (value) => rename.send({ type: "commit", value }),
        cancelRename: () => rename.send({ type: "cancel" }),
        // A handle of a node at its connection limit is disabled, so it doesn't invite a drag
        // that would be refused.
        canConnectOutgoing: canTakeEdge(capacityModel, n.id, "outgoing"),
        canConnectIncoming: canTakeEdge(capacityModel, n.id, "incoming"),
        entering: entering.nodes.has(n.id),
        accept: acceptFor(changes, "node", n.id),
      },
      ...(isRemoved && { selectable: false, connectable: false }),
      // A diamond only fills part of its box, so its wrapper lets the pointer through to the
      // diamond itself. Clicks on the diamond still bubble up and select the node.
      style: {
        width,
        height,
        ...(n.type === NODE_TYPES.Decision && { pointerEvents: "none" }),
      },
      // The nodes are rebuilt on every change. Without measured, React Flow hides a rebuilt node
      // until it measures it again, which drops fast clicks, breaks autoFocus and unmounts its
      // edges for a frame.
      measured: { width, height },
    };
  });

  const edges = graph.edges.map((e) => {
    const route = routeById.get(e.id);
    const mark = changes?.marks.edges.get(e.id);
    return {
      id: e.id,
      type: e.relation,
      source: e.source,
      target: e.target,
      className:
        [entering.edges.has(e.id) && "relation-entering", diffClassName(mark)]
          .filter(Boolean)
          .join(" ") || undefined,
      data: {
        points: route.points,
        curve: drawnModel.edgeCurve,
        label: e.label,
        relation: e.relation,
        sourceRelation: e.sourceRelation ?? null,
        stroke: e.stroke ?? null,
        depth: e.depth ?? null,
        sourceMultiplicity: e.sourceMultiplicity ?? null,
        targetMultiplicity: e.targetMultiplicity ?? null,
        labelPos: route.labelPos,
        editing: mark === "removed" ? undefined : editing,
        selected: open?.kind === "edge" && open.id === e.id,
        labelEditing: isRenaming(rename.current, "edge", e.id),
        startRename: () =>
          rename.send({ type: "open", target: { kind: "edge", id: e.id } }),
        commitRename: (value) => rename.send({ type: "commit", value }),
        cancelRename: () => rename.send({ type: "cancel" }),
        moving: e.id === movingEdgeId,
        reconnect,
        entering: entering.edges.has(e.id),
        mark,
        before: changes?.before.edges.get(e.id),
        accept: acceptFor(changes, "edge", e.id),
      },
      ...(mark === "removed" && { selectable: false }),
    };
  });

  return {
    nodes: [
      ...titleNodes(graph, drawnModel),
      ...subgraphNodes(graph, drawnModel, changes, {
        editing,
        open,
        rename,
        select,
      }),
      ...beforeNodes(graph, layoutById, changes),
      ...nodes,
    ],
    edges,
  };
}

/**
 * View of a graph diagram with editor features (if any)
 *
 * Each inspector is rendered once and moved to the selected node or edge, so it slides there
 * instead of popping in. Differences (if any) are drawn on the graph: added items in green, removed
 * items in red, and a changed item in green with its base version in red. Removed items can't be
 * edited.
 *
 * @param {Object} props
 * @param {Object} props.graph Diagram's graph model
 * @param {Object} props.positioned Positional model of the graph
 * @param {Object} [props.editing] Editor features (if any), the diagram is read-only without them
 * @param {(command: Object) => void} props.editing.apply Applies an edit command to the diagram
 * @param {Function} props.editing.NodeInspector Inspector shown for a selected node
 * @param {Function} props.editing.EdgeInspector Inspector shown for a selected edge
 * @param {Function} [props.editing.SubgraphInspector] Inspector shown for a selected subgraph (if
 * the diagram type edits subgraphs)
 * @param {Object} props.editing.rules How editing works in the diagram type, see editing/diagramEditing.js
 * @param {Function} [props.editing.layoutMoves] Lays out every place a dragged node can move to (if
 * nodes can be moved with a preview)
 * @param {Function} [props.editing.subgraphChanges] Moves of a dragged node into another subgraph (if
 * nodes can be moved without a preview)
 * @param {Function} [props.editing.layoutNewSteps] Lays out every place a new node can go (if any)
 * @param {Object} [props.changes] Differences to draw on the graph (if any)
 * @param {Object} props.changes.graph Graph the differences were made on, the same as props.graph
 * @param {Object} props.changes.marks Mark of each added, removed or changed node, edge and subgraph by id
 * @param {Object} props.changes.before Base version of each changed node, edge, subgraph and class
 * @param {Object} props.changes.parts What differs about each changed node by id
 * @param {(change: Object) => void} [props.changes.onAccept] Accepts one change, as `{ kind, id }` (if changes can be accepted)
 * @returns {JSX.Element}
 */
export function GraphView({ graph, positioned, editing, changes }) {
  const [open, setOpen] = useState(null); // Selected node, edge or subgraph as { kind, id }, or null.
  // Camera, shared with the other views of a review (if any).
  const camera = useSharedCamera();
  // React Flow instance of this view, which Space fits to the diagram.
  const flowInstance = useRef(null);
  // Graph the edits and their rules work on.
  const editedGraph = useMemo(
    () => withoutRemoved(graph, changes),
    [graph, changes],
  );
  // An edit can give the selected node another id, such as renaming a class or a plain idea of a
  // mindmap, which is named by its text. The selection follows the node to its new id.
  const applyAndFollow = useCallback(
    (command) => {
      editing.apply(command);
      if (open?.kind !== "node") return;
      const after = applyEditToGraph(editedGraph, command);
      if (after.nodes.some((n) => n.id === open.id)) return;
      const at = editedGraph.nodes.findIndex((n) => n.id === open.id);
      if (after.nodes.length === editedGraph.nodes.length && after.nodes[at])
        setOpen({ kind: "node", id: after.nodes[at].id });
    },
    [editing, open, editedGraph],
  );
  const following = useMemo(
    () => editing && { ...editing, apply: applyAndFollow },
    [editing, applyAndFollow],
  );
  // Gestures for renaming a label, moving the end of a relation and dragging out a new relation.
  const rename = useInlineRename(following?.apply);
  const reconnect = useReconnectRelation(editedGraph, editing?.apply);
  // A new step, from the keyboard or dropped on empty canvas, is selected and renamed right away.
  // A new step dropped on the canvas goes into the subgraph under the drop point, or at the top
  // outside every subgraph. Without a drop point, it goes into its source's subgraph.
  const addNext = useCallback(
    async (source, dropPoint = null, extra = {}) => {
      let command = {
        ...newNodeCommand(editing.rules, editedGraph, source),
        ...extra,
      };
      const { id } = command;
      if (dropPoint && editing.layoutNewSteps) {
        const placements = await editing.layoutNewSteps(editedGraph, command);
        const index = dropLanding(
          placements,
          id,
          dropPoint,
          dropPoint,
          positioned.subgraphs,
        );
        if (index !== -1) command = placements[index].command;
      } else if (dropPoint) {
        const parent = innermostBoxAt(positioned.subgraphs, dropPoint);
        command = { ...command, parent };
      }
      editing.apply(command);
      setOpen({ kind: "node", id });
      rename.send({ type: "open", target: { kind: "node", id } });
    },
    [editedGraph, positioned, editing, rename],
  );
  // Where the relation being drawn was released, in diagram coordinates.
  const dropPoint = useRef(null);
  const applyCreated = useCallback(
    (command) =>
      command.kind === "addNodeFrom"
        ? addNext(command.source, dropPoint.current)
        : editing?.apply(command),
    [addNext, editing],
  );
  const create = useCreateRelation(editedGraph, editing && applyCreated);
  const [showsShortcuts, setShowsShortcuts] = useState(false);
  // New relation whose target is picked with the keyboard (if any), as { source, target }.
  const [connecting, setConnecting] = useState(null);
  // Picking stops when the selection moves away from the relation's source.
  useEffect(() => {
    if (connecting && !(open?.kind === "node" && open.id === connecting.source))
      setConnecting(null);
  }, [open, connecting]);
  const movingEdgeId = reconnect.movingEdgeId;

  // The view moves to each new layout instead of jumping to it.
  // While a node is moved, the diagram shows the layout it would get where the node lands.
  const [movePreview, setMovePreview] = useState(null);
  const shownGraph = movePreview?.graph ?? graph;
  const shownPositioned = movePreview?.positioned ?? positioned;
  const drawnModel = useMemo(
    () => drawnRoutes(shownGraph, shownPositioned),
    [shownGraph, shownPositioned],
  );
  const { model: shownModel, entering } = useLayoutTransition(drawnModel);
  // A node or subgraph goes in a new subgraph, which is selected and renamed right away.
  const group = useCallback(
    (id) => {
      const subgraph = nextSubgraphId(editedGraph);
      following.apply({
        kind: "groupInSubgraph",
        item: id,
        id: subgraph,
        label: subgraph,
      });
      setOpen({ kind: "subgraph", id: subgraph });
      rename.send({ type: "open", target: { kind: "subgraph", id: subgraph } });
    },
    [editedGraph, following, rename],
  );
  useKeyboardEditing({
    group,
    editing: following,
    graph: editedGraph,
    drawn: shownModel,
    open,
    select: setOpen,
    rename,
    addNext,
    toggleHelp: () => setShowsShortcuts((shows) => !shows),
    fit: () => camera.fit(flowInstance.current),
    connecting,
    setConnecting,
  });

  const { nodes, edges } = useMemo(
    () =>
      toFlow(
        shownGraph,
        shownModel,
        entering,
        editing,
        open,
        rename,
        movingEdgeId,
        reconnect,
        changes,
        setOpen,
      ),
    [
      shownGraph,
      shownModel,
      entering,
      editing,
      open,
      rename,
      movingEdgeId,
      reconnect,
      changes,
    ],
  );
  const classDefs = editedGraph.classDefs ?? [];

  const openNode =
    open?.kind === "node"
      ? editedGraph.nodes.find((n) => n.id === open.id)
      : null;
  const openEdge =
    open?.kind === "edge"
      ? editedGraph.edges.find((e) => e.id === open.id)
      : null;
  const openEdgeRoute =
    openEdge && shownModel.edges.find((e) => e.id === open.id);
  const openEdgeAnchor = openEdgeRoute?.labelPos;
  // Box of the selection, so the camera can follow it when it goes out of view.
  // The relation being picked, with its target marked, and whether the rules allow it.
  const picking = useMemo(() => {
    if (!connecting) return null;
    const boxOf = (id) => shownModel.nodes.find((n) => n.id === id);
    const labelOf = (id) => editedGraph.nodes.find((n) => n.id === id)?.label;
    const sourceBox = boxOf(connecting.source);
    const targetBox = boxOf(connecting.target);
    if (!sourceBox || !targetBox) return null;
    return {
      source: { box: sourceBox, label: labelOf(connecting.source) },
      target: { box: targetBox, label: labelOf(connecting.target) },
      isAllowed: canConnect(editedGraph, connecting.source, connecting.target),
    };
  }, [connecting, shownModel, editedGraph]);
  const flowNodes = useMemo(() => {
    const withClass = (n, mark) => ({
      ...n,
      className: [n.className, mark].filter(Boolean).join(" "),
    });
    let marked = nodes;
    if (picking) {
      const mark = picking.isAllowed
        ? "graph-node-wrapper-connect-target"
        : "graph-node-wrapper-connect-target is-refused";
      marked = marked.map((n) =>
        n.id === connecting.target ? withClass(n, mark) : n,
      );
    }
    // The moved node follows the pointer, above the rest. The node it would go under (if any) is
    // marked like the target of a new relation.
    if (movePreview) {
      marked = marked.map((n) => {
        if (n.id === movePreview.nodeId)
          return {
            ...withClass(n, "graph-node-wrapper-moving"),
            position: movePreview.float,
            zIndex: 1000,
          };
        if (n.id === movePreview.target)
          return withClass(n, "graph-node-wrapper-connect-target");
        return n;
      });
    }
    return marked;
  }, [nodes, picking, connecting, movePreview]);

  // Box of the selection in the layout the view moves to, so the view follows it to where it lands.
  const openBox = useMemo(() => {
    if (open?.kind === "node")
      return drawnModel.nodes.find((n) => n.id === open.id) ?? null;
    const route =
      open?.kind === "edge" && drawnModel.edges.find((e) => e.id === open.id);
    if (!route) return null;
    const point =
      route.labelPos ?? route.points[Math.floor(route.points.length / 2)];
    return { x: point.x, y: point.y, width: 0, height: 0 };
  }, [open, drawnModel]);

  const isValidConnection = useCallback(
    (connection) =>
      canConnect(editedGraph, connection.source, connection.target, {
        movingEdgeId:
          reconnect.gesture.current.state === "moving"
            ? reconnect.gesture.current.edge
            : null,
        hasLeftOrigin: hasLeftOrigin(create.gesture.current),
      }),
    [editedGraph, reconnect.gesture, create.gesture],
  );
  const onConnectStart = useCallback(
    (_, params) => create.send({ type: "start", nodeId: params?.nodeId }),
    [create],
  );
  const onLeaveOrigin = useCallback(
    () => create.send({ type: "leaveOrigin" }),
    [create],
  );
  const onConnect = useCallback(
    (connection) =>
      create.send({
        type: "drop",
        source: connection.source,
        target: connection.target,
      }),
    [create],
  );
  // A new relation released on empty canvas creates a node and connects it. A moved relation end
  // released there creates nothing.
  const onConnectEnd = useCallback(
    (event, connectionState) => {
      if (!editing || !connectionState.fromNode) return;
      // The release point, from the pointer, in diagram coordinates.
      const released = event?.changedTouches?.[0] ?? event;
      dropPoint.current =
        released && flowInstance.current
          ? flowInstance.current.screenToFlowPosition({
              x: released.clientX,
              y: released.clientY,
            })
          : null;
      create.send({
        type: "release",
        source: connectionState.fromNode.id,
        overNode: !!connectionState.toNode,
        reconnecting: reconnect.gesture.current.state === "moving",
      });
    },
    [editing, create, reconnect.gesture],
  );

  return (
    <ReactFlow
      nodes={flowNodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={relationEdgeTypes}
      {...camera.flowProps}
      onInit={(instance) => {
        flowInstance.current = instance;
        camera.flowProps.onInit?.(instance);
      }}
      minZoom={MIN_ZOOM}
      // Reef has its own selection, so Shift is free to move nodes instead of drawing a
      // selection box.
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
      nodesDraggable={false}
      nodesConnectable={!!editing}
      elementsSelectable={!!editing}
      // Relation ends are dragged with the grab area of the edge instead.
      edgesReconnectable={false}
      // Focusable nodes and edges take focus on every click, which resets Chromium's click count and
      // stops double-clicks from firing.
      nodesFocusable={false}
      edgesFocusable={false}
      // Pressing anywhere on a node starts a connection drag, so a click must stay a click. A few
      // pixels of slack keep an unsteady click or double-click from turning into a drag.
      connectOnClick={false}
      connectionDragThreshold={DRAG_THRESHOLD}
      isValidConnection={isValidConnection}
      onConnectStart={onConnectStart}
      onConnect={onConnect}
      onConnectEnd={onConnectEnd}
      connectionLineComponent={ConnectionPreview}
      className={movingEdgeId ? "is-reconnecting" : undefined}
      onNodeClick={(_, node) =>
        editing && setOpen({ kind: "node", id: node.id })
      }
      onEdgeClick={(_, edge) =>
        editing && setOpen({ kind: "edge", id: edge.id })
      }
      onPaneClick={() => setOpen(null)}
      proOptions={{ hideAttribution: true }}
    >
      <RelationMarkers />
      <CameraFollower viewId={camera.viewId} />
      <SelectionFollower
        box={picking ? picking.target.box : openBox}
        selectionKey={
          picking
            ? `connect:${connecting.target}`
            : open && `${open.kind}:${open.id}`
        }
      />
      {picking && <RelationPicker {...picking} />}
      <NodeMover
        editing={editing}
        graph={graph}
        positioned={positioned}
        onPreview={setMovePreview}
      />
      {movePreview?.landing && <MoveLanding box={movePreview.landing} />}
      <OriginLeaveWatcher onLeave={onLeaveOrigin} />
      <Background gap={22} />
      {editing && showsShortcuts && (
        <Panel position="top-right">
          <KeyboardShortcuts onClose={() => setShowsShortcuts(false)} />
        </Panel>
      )}
      <Panel position="bottom-left" className="canvas-controls">
        <Legend
          classDefs={changes ? (graph.classDefs ?? []) : classDefs}
          onEdit={editing?.apply}
          changes={changes}
        />
        <FitViewControl />
        {editing && (
          <Button
            icon={<span className="shortcuts-icon">?</span>}
            title="Keyboard shortcuts (?)"
            action={() => setShowsShortcuts((shows) => !shows)}
          />
        )}
      </Panel>
      {editing && (
        <editing.NodeInspector
          nodeId={open?.kind === "node" ? open.id : undefined}
          onGroup={() => group(open.id)}
          isVisible={!!openNode}
          node={openNode}
          graph={editedGraph}
          apply={following.apply}
          onEditNode={(id) => {
            setOpen({ kind: "node", id });
            rename.send({ type: "open", target: { kind: "node", id } });
          }}
          classDefs={classDefs}
          currentClassName={openNode?.className ?? null}
          canSetType={(type) =>
            !!openNode && canSetNodeType(editedGraph, openNode.id, type)
          }
          onSetType={(type) =>
            following.apply({ kind: "setNodeType", node: open.id, type })
          }
          onSetClass={(className) =>
            editing.apply({ kind: "setNodeClass", node: open.id, className })
          }
          onDelete={() => {
            const after = selectionAfterNodeDelete(editedGraph, open.id);
            editing.apply({ kind: "deleteNode", node: open.id });
            setOpen(after);
          }}
        />
      )}
      {editing && (
        <editing.EdgeInspector
          edgeId={open?.kind === "edge" ? open.id : undefined}
          x={openEdgeAnchor?.x}
          y={openEdgeAnchor && openEdgeAnchor.y - 14}
          relation={openEdge?.relation}
          edge={openEdge}
          graph={editedGraph}
          isVisible={!!openEdge}
          apply={following.apply}
          onSetRelation={(relation) =>
            editing.apply({ kind: "setEdgeRelation", edge: open.id, relation })
          }
          onDelete={() => {
            const after = selectionAfterEdgeDelete(editedGraph, open.id);
            editing.apply({ kind: "deleteEdge", edge: open.id });
            setOpen(after);
          }}
        />
      )}
      {editing?.SubgraphInspector && (
        <editing.SubgraphInspector
          subgraphId={open?.kind === "subgraph" ? open.id : undefined}
          subgraph={
            open?.kind === "subgraph"
              ? ((editedGraph.subgraphs ?? []).find((s) => s.id === open.id) ??
                null)
              : null
          }
          classDefs={classDefs}
          apply={following.apply}
          onGroup={() => group(open.id)}
          onRemoved={() => setOpen(null)}
          name={editing.rules.subgraphName}
        />
      )}
    </ReactFlow>
  );
}
