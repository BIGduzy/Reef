import { Background, Panel, ReactFlow, useConnection } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { MIN_ZOOM } from "./viewport";
import { drawnRoutes } from "../../domain/geometry/drawnGeometry";
import { useLayoutTransition } from "./useLayoutTransition";
import { Legend } from "../ui/Legend";
import { ConnectionPreview } from "./ConnectionPreview";
import { FitViewControl } from "./FitViewControl";
import { GraphNode } from "./GraphNode";
import { SubgraphBox } from "./SubgraphBox";
import { RelationMarkers, relationEdgeTypes } from "./RelationEdges";
import { useCreateRelation } from "./useCreateRelation";
import { useInlineRename } from "./useInlineRename";
import { useReconnectRelation } from "./useReconnectRelation";

const nodeTypes = { graphNode: GraphNode, subgraph: SubgraphBox };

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
 * pointer through.
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Positions of the subgraph boxes as drawn
 * @returns {Object[]}
 */
function subgraphNodes(graph, drawnModel) {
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
        data: { label: subgraph.label },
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
 * Editor features and gesture state are passed to every node and edge as data.
 *
 * @param {Object} graph Diagram's graph model
 * @param {Object} drawnModel Positions of the nodes and routes of the edges as drawn
 * @param {Object} entering Nodes and edges that are fading in
 * @param {Object} [editing] Editor features (if any)
 * @param {Object} [open] Selected node or edge (if any)
 * @param {Object} rename Inline rename gesture
 * @param {string} [movingEdgeId] Edge whose end is being moved (if any)
 * @param {Object} reconnect Gesture for moving the end of a relation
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
) {
  const capacityModel = withoutEdge(graph, movingEdgeId);
  const layoutById = new Map(drawnModel.nodes.map((n) => [n.id, n]));
  const routeById = new Map(drawnModel.edges.map((e) => [e.id, e]));

  const nodes = graph.nodes.map((n) => {
    const { x, y, width, height } = layoutById.get(n.id);
    // The selection ring goes on React Flow's node wrapper, because a diamond's clip-path hides
    // anything drawn around the node itself.
    return {
      id: n.id,
      type: "graphNode",
      position: { x, y },
      className:
        [
          n.shape === "diamond" && "graph-node-wrapper-diamond",
          n.shape === "stadium" && "graph-node-wrapper-stadium",
          open?.kind === "node" &&
            open.id === n.id &&
            "graph-node-wrapper-selected",
        ]
          .filter(Boolean)
          .join(" ") || undefined,
      data: {
        label: n.label,
        core: n.core,
        shape: n.shape,
        role: n.role,
        style: n.style,
        editing,
        selected: open?.kind === "node" && open.id === n.id,
        // Rename state is kept outside the node, because React Flow remounts nodes when the
        // selection changes.
        renaming: isRenaming(rename.current, "node", n.id),
        startRename: () =>
          rename.send({ type: "open", target: { kind: "node", id: n.id } }),
        commitRename: (value) => rename.send({ type: "commit", value }),
        // A handle of a node at its connection limit is disabled, so it doesn't invite a drag
        // that would be refused.
        canConnectOutgoing: canTakeEdge(capacityModel, n.id, "outgoing"),
        canConnectIncoming: canTakeEdge(capacityModel, n.id, "incoming"),
        entering: entering.nodes.has(n.id),
      },
      // A diamond only fills part of its box, so its wrapper lets the pointer through to the
      // diamond itself. Clicks on the diamond still bubble up and select the node.
      style: {
        width,
        height,
        ...(n.shape === "diamond" && { pointerEvents: "none" }),
      },
      // The nodes are rebuilt on every change. Without measured, React Flow hides a rebuilt node
      // until it measures it again, which drops fast clicks, breaks autoFocus and unmounts its
      // edges for a frame.
      measured: { width, height },
    };
  });

  const edges = graph.edges.map((e) => {
    const route = routeById.get(e.id);
    return {
      id: e.id,
      type: e.relation,
      source: e.source,
      target: e.target,
      className: entering.edges.has(e.id) ? "relation-entering" : undefined,
      data: {
        points: route.points,
        curve: drawnModel.edgeCurve,
        label: e.label,
        labelPos: route.labelPos,
        editing,
        selected: open?.kind === "edge" && open.id === e.id,
        labelEditing: isRenaming(rename.current, "edge", e.id),
        startRename: () =>
          rename.send({ type: "open", target: { kind: "edge", id: e.id } }),
        commitRename: (value) => rename.send({ type: "commit", value }),
        moving: e.id === movingEdgeId,
        reconnect,
        entering: entering.edges.has(e.id),
      },
    };
  });

  return { nodes: [...subgraphNodes(graph, drawnModel), ...nodes], edges };
}

/**
 * View of a graph diagram with editor features (if any)
 *
 * Each inspector is rendered once and moved to the selected node or edge, so it slides there
 * instead of popping in.
 *
 * @param {Object} props
 * @param {Object} props.graph Diagram's graph model
 * @param {Object} props.positioned Positional model of the graph
 * @param {Object} [props.editing] Editor features (if any), the diagram is read-only without them
 * @param {(command: Object) => void} props.editing.apply Applies an edit command to the diagram
 * @param {Function} props.editing.NodeInspector Inspector shown for a selected node
 * @param {Function} props.editing.EdgeInspector Inspector shown for a selected edge
 * @returns {JSX.Element}
 */
export function GraphView({ graph, positioned, editing }) {
  const [open, setOpen] = useState(null); // Selected node or edge as { kind, id }, or null.
  // Gestures for renaming a label, moving the end of a relation and dragging out a new relation.
  const rename = useInlineRename(editing?.apply);
  const reconnect = useReconnectRelation(graph, editing?.apply);
  const create = useCreateRelation(graph, editing?.apply);
  const movingEdgeId = reconnect.movingEdgeId;

  // The view moves to each new layout instead of jumping to it.
  const drawnModel = useMemo(
    () => drawnRoutes(graph, positioned),
    [graph, positioned],
  );
  const { model: shownModel, entering } = useLayoutTransition(drawnModel);

  const { nodes, edges } = useMemo(
    () =>
      toFlow(
        graph,
        shownModel,
        entering,
        editing,
        open,
        rename,
        movingEdgeId,
        reconnect,
      ),
    [
      graph,
      shownModel,
      entering,
      editing,
      open,
      rename,
      movingEdgeId,
      reconnect,
    ],
  );
  const classDefs = graph.classDefs ?? [];

  const openNode =
    open?.kind === "node" ? graph.nodes.find((n) => n.id === open.id) : null;
  const openEdge =
    open?.kind === "edge" ? graph.edges.find((e) => e.id === open.id) : null;
  const openEdgeRoute =
    openEdge && shownModel.edges.find((e) => e.id === open.id);
  const openEdgeAnchor = openEdgeRoute?.labelPos;

  const isValidConnection = useCallback(
    (connection) =>
      canConnect(graph, connection.source, connection.target, {
        movingEdgeId:
          reconnect.gesture.current.state === "moving"
            ? reconnect.gesture.current.edge
            : null,
        hasLeftOrigin: hasLeftOrigin(create.gesture.current),
      }),
    [graph, reconnect.gesture, create.gesture],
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
    (_, connectionState) => {
      if (!editing || !connectionState.fromNode) return;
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
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={relationEdgeTypes}
      fitView
      minZoom={MIN_ZOOM}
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
      <OriginLeaveWatcher onLeave={onLeaveOrigin} />
      <Background gap={22} />
      <Panel position="bottom-left" className="canvas-controls">
        <Legend classDefs={classDefs} onEdit={editing?.apply} />
        <FitViewControl />
      </Panel>
      {editing && (
        <editing.NodeInspector
          nodeId={open?.kind === "node" ? open.id : undefined}
          isVisible={!!openNode}
          classDefs={classDefs}
          currentClassName={openNode?.className ?? null}
          onSetShape={(shape) =>
            editing.apply({ kind: "setNodeShape", node: open.id, shape })
          }
          onSetClass={(className) =>
            editing.apply({ kind: "setNodeClass", node: open.id, className })
          }
          onDelete={() => {
            editing.apply({ kind: "deleteNode", node: open.id });
            setOpen(null);
          }}
        />
      )}
      {editing && (
        <editing.EdgeInspector
          edgeId={open?.kind === "edge" ? open.id : undefined}
          x={openEdgeAnchor?.x}
          y={openEdgeAnchor && openEdgeAnchor.y - 14}
          relation={openEdge?.relation}
          isVisible={!!openEdge}
          onSetRelation={(relation) =>
            editing.apply({ kind: "setEdgeRelation", edge: open.id, relation })
          }
          onDelete={() => {
            editing.apply({ kind: "deleteEdge", edge: open.id });
            setOpen(null);
          }}
        />
      )}
    </ReactFlow>
  );
}
