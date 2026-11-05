import { useCallback, useRef } from "react";
import { createRelation, idle } from "../../editing/gestures/createRelation";

/**
 * Drives the gesture of dragging out a new relation
 *
 * Sends gesture events to the createRelation machine and applies the command it produces (if
 * any). The state lives in a ref, because React Flow checks connections while the pointer moves,
 * before any re-render.
 *
 * @param {Object} graph Diagram's graph model
 * @param {(command: Object) => void} [apply] Applies an edit command to the diagram (if any)
 * @returns {{gesture: {current: Object}, send: (event: Object) => void}} Gesture state and a
 *   function that sends a gesture event
 */
export function useCreateRelation(graph, apply) {
  const gesture = useRef(idle);
  const send = useCallback(
    (event) => {
      const next = createRelation(gesture.current, event, graph);
      gesture.current = next;
      if (next.command) apply?.(next.command);
    },
    [graph, apply],
  );
  return { gesture, send };
}
