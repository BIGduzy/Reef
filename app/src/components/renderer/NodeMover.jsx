import { useOptionsStore, useReactFlow, ViewportPortal } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { dropLanding, innermostBoxAt } from "../../domain/geometry/navigation";
import { DRAG_THRESHOLD } from "../../editing/gestures/createRelation";
import { subgraphsWithin } from "../../editing/subgraphEdits";

// Room around a target's box in the shown layout that still keeps it the target.
const STICKY_MARGIN = 10;

/**
 * Box grown on every side
 *
 * @param {{id: string, x: number, y: number, width: number, height: number}} box Box to grow
 * @param {number} margin Room to add on every side
 * @returns {Object}
 */
function grownBox(box, margin) {
  return {
    ...box,
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
}

/**
 * Moves a node, or a subgraph by its title, by dragging it with Shift held
 *
 * When the drag starts, every place the node can move to is laid out. While dragging, the node
 * follows the pointer. The box under the pointer decides where the node goes, a subgraph, or what
 * the diagram type drops onto, such as an idea of a mindmap, which is marked and stays the target
 * while the pointer follows it where the shown layout puts it. Among the layouts that put the node
 * there, the diagram shows the one in which it lands nearest, and where nothing can take the node
 * it stays where it is. Without layouts of the moves, the box under the pointer is outlined
 * and nothing else changes. Dropping applies that move, and Escape cancels. A plain drag still draws
 * a relation. Goes inside the view's React Flow.
 *
 * @param {Object} props
 * @param {Object} [props.editing] Editor features (if any), nothing moves without
 * layoutMoves or subgraphChanges
 * @param {Object} props.graph Graph model as it is
 * @param {Object} props.positioned Positional model of the graph as it is
 * @param {(preview: Object|null) => void} props.onPreview Called with what the diagram shows while
 * dragging, as { nodeId, graph, positioned, float, landing, target }, and with null when the drag
 * ends
 * @returns {null}
 */
export function NodeMover({ editing, graph, positioned, onPreview }) {
  const { screenToFlowPosition } = useReactFlow();
  const element = useOptionsStore((state) => state.domNode);
  // The listeners read the latest props, so they don't need to be added again on every render.
  const latest = useRef({ editing, graph, positioned, onPreview });
  latest.current = { editing, graph, positioned, onPreview };

  useEffect(() => {
    if (!element) return undefined;
    let drag = null;

    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey, true);
      if (drag?.hasStarted) latest.current.onPreview(null);
      drag = null;
    };

    const show = (screen) => {
      const point = screenToFlowPosition(screen);
      const float = { x: point.x - drag.grab.x, y: point.y - drag.grab.y };
      if (drag.changes) {
        const parent = innermostBoxAt(drag.boxes, point);
        // Of the places in what it goes into, the node gets the last one.
        drag.change = drag.changes.findLast((c) => c.parent === parent) ?? null;
        latest.current.onPreview({
          nodeId: drag.id,
          float,
          landing: drag.change && drag.boxes.find((box) => box.id === parent),
        });
        return;
      }
      if (!drag.layouts) {
        latest.current.onPreview({ nodeId: drag.id, float });
        return;
      }
      const center = {
        x: float.x + drag.size.width / 2,
        y: float.y + drag.size.height / 2,
      };
      // A node dropped onto stays the target while the pointer is where it was or where the shown
      // layout has it, so a layout that moves it doesn't take it away from under the pointer.
      const shown = drag.target
        ? drag.layouts[drag.index]?.positioned.nodes.find(
            (n) => n.id === drag.target,
          )
        : null;
      const boxes = shown
        ? [...drag.boxes, grownBox(shown, STICKY_MARGIN)]
        : drag.boxes;
      const index = dropLanding(
        drag.layouts,
        drag.id,
        point,
        center,
        boxes,
        drag.placeOf,
      );
      // Where nothing can take the node, it stays where it is.
      drag.index = index === -1 ? 0 : index;
      drag.target = drag.placeOf ? innermostBoxAt(boxes, point) : null;
      const layout = drag.layouts[drag.index];
      latest.current.onPreview({
        nodeId: drag.id,
        graph: layout.graph,
        positioned: layout.positioned,
        float,
        landing: (drag.isSubgraph
          ? layout.positioned.subgraphs
          : layout.positioned.nodes
        )?.find((n) => n.id === drag.id),
        // A node the drop goes onto is marked, so the drag shows what it lands under.
        target: drag.target,
      });
    };

    const onMove = (event) => {
      const moved = Math.hypot(
        event.clientX - drag.start.x,
        event.clientY - drag.start.y,
      );
      if (!drag.hasStarted && moved < DRAG_THRESHOLD) return;
      drag.hasStarted = true;
      drag.last = { x: event.clientX, y: event.clientY };
      show(drag.last);
    };

    const onUp = () => {
      const command =
        drag?.hasStarted &&
        (drag.changes ? drag.change : drag.layouts?.[drag.index]?.command);
      const { editing: features } = latest.current;
      end();
      if (command) features.apply(command);
    };

    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      end();
    };

    const onPress = (event) => {
      const {
        editing: features,
        graph: model,
        positioned: layout,
      } = latest.current;
      if (!event.shiftKey || event.button !== 0) return;
      if (!features?.layoutMoves && !features?.subgraphChanges) return;
      // A subgraph moves by its title, in a diagram type whose subgraphs can be edited.
      const nodeElement = event.target.closest?.(
        features.rules?.editsSubgraphs
          ? ".react-flow__node-graphNode, .react-flow__node-subgraph"
          : ".react-flow__node-graphNode",
      );
      const id = nodeElement?.dataset.id;
      if (!id || nodeElement.classList.contains("diff-removed")) return;
      const isSubgraph = nodeElement.classList.contains(
        "react-flow__node-subgraph",
      );
      // A Shift press on a node moves it, so the node doesn't start drawing a relation.
      event.stopPropagation();
      event.preventDefault();
      if (event.type !== "pointerdown" || drag) return;
      const box = (isSubgraph ? layout.subgraphs : layout.nodes)?.find(
        (n) => n.id === id,
      );
      if (!box) return;
      const point = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      // Boxes as they are now, which decide what the pointer is in. They are the subgraphs, or what
      // the diagram type drops onto, such as the ideas of a mindmap.
      const targets = features.rules?.dropTargets?.(model, layout, id);
      drag = {
        id,
        start: { x: event.clientX, y: event.clientY },
        grab: { x: point.x - box.x, y: point.y - box.y },
        size: { width: box.width, height: box.height },
        // A subgraph can't go into itself or a subgraph inside it.
        boxes:
          targets?.boxes ??
          (layout.subgraphs ?? []).filter(
            (s) => !isSubgraph || !subgraphsWithin(model, id).has(s.id),
          ),
        isSubgraph,
        placeOf: targets?.placeOf ?? null,
        target: null,
        hasStarted: false,
        layouts: null,
        index: 0,
        // Moves without a layout to show, and the one the pointer is at (if any).
        changes: features.layoutMoves
          ? null
          : features.subgraphChanges(model, id),
        change: null,
      };
      const current = drag;
      features.layoutMoves?.(model, layout, id).then((layouts) => {
        if (drag !== current) return;
        drag.layouts = layouts;
        if (drag.hasStarted) show(drag.last);
      });
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("keydown", onKey, true);
    };

    element.addEventListener("pointerdown", onPress, true);
    element.addEventListener("mousedown", onPress, true);
    return () => {
      element.removeEventListener("pointerdown", onPress, true);
      element.removeEventListener("mousedown", onPress, true);
      end();
    };
  }, [element, screenToFlowPosition]);

  return null;
}

/**
 * Dashed outline where a moved node lands when it's dropped
 *
 * @param {Object} props
 * @param {{x: number, y: number, width: number, height: number}} props.box Box the node lands in
 * @returns {JSX.Element}
 */
export function MoveLanding({ box }) {
  return (
    <ViewportPortal>
      <div
        className="move-landing"
        aria-hidden="true"
        style={{
          transform: `translate(${box.x}px, ${box.y}px)`,
          width: box.width,
          height: box.height,
        }}
      />
    </ViewportPortal>
  );
}
