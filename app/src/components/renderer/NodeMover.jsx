import { useReactFlow, useStore, ViewportPortal } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { dropLanding } from "../../domain/geometry/navigation";
import { DRAG_THRESHOLD } from "../../editing/gestures/createRelation";

/**
 * Moves a flowchart node by dragging it with Shift held
 *
 * When the drag starts, every place the node can move to is laid out. While dragging, the node
 * follows the pointer. The subgraph under the pointer decides where the node goes, and among the
 * layouts that put it there, the diagram shows the one in which the node lands nearest. Dropping applies that move, and Escape cancels. A plain drag still draws a relation. Goes
 * inside the view's React Flow.
 *
 * @param {Object} props
 * @param {Object} [props.editing] Editor features (if any), nothing moves without layoutMoves
 * @param {Object} props.graph Graph model as it is
 * @param {Object} props.positioned Positional model of the graph as it is
 * @param {(preview: Object|null) => void} props.onPreview Called with what the diagram shows while
 * dragging, as { nodeId, graph, positioned, float, landing }, and with null when the drag ends
 * @returns {null}
 */
export function NodeMover({ editing, graph, positioned, onPreview }) {
  const { screenToFlowPosition } = useReactFlow();
  const element = useStore((state) => state.domNode);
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
      if (!drag.layouts) {
        latest.current.onPreview({ nodeId: drag.id, float });
        return;
      }
      const center = {
        x: float.x + drag.size.width / 2,
        y: float.y + drag.size.height / 2,
      };
      drag.index = dropLanding(
        drag.layouts,
        drag.id,
        point,
        center,
        drag.boxes,
      );
      const layout = drag.layouts[drag.index];
      latest.current.onPreview({
        nodeId: drag.id,
        graph: layout.graph,
        positioned: layout.positioned,
        float,
        landing: layout.positioned.nodes.find((n) => n.id === drag.id),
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
        drag?.hasStarted && drag.layouts && drag.layouts[drag.index]?.command;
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
      if (!event.shiftKey || event.button !== 0 || !features?.layoutMoves)
        return;
      const nodeElement = event.target.closest?.(".react-flow__node-graphNode");
      const id = nodeElement?.dataset.id;
      if (!id || nodeElement.classList.contains("diff-removed")) return;
      // A Shift press on a node moves it, so the node doesn't start drawing a relation.
      event.stopPropagation();
      event.preventDefault();
      if (event.type !== "pointerdown" || drag) return;
      const box = layout.nodes.find((n) => n.id === id);
      if (!box) return;
      const point = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      drag = {
        id,
        start: { x: event.clientX, y: event.clientY },
        grab: { x: point.x - box.x, y: point.y - box.y },
        size: { width: box.width, height: box.height },
        // Subgraph boxes as they are now, which decide what the pointer is in.
        boxes: layout.subgraphs ?? [],
        hasStarted: false,
        layouts: null,
        index: 0,
      };
      const current = drag;
      features.layoutMoves(model, layout, id).then((layouts) => {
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
