import { useCallback, useRef, useState } from "react";
import {
  idle,
  reconnectRelation,
} from "../../editing/gestures/reconnectRelation";

/**
 * Drives the gesture of moving one end of a relation
 *
 * Sends gesture events to the reconnectRelation machine and applies the command it produces (if
 * any). The state lives in a ref, because React Flow reads it in callbacks during the drag.
 *
 * @param {Object} graph Diagram's graph model
 * @param {(command: Object) => void} [apply] Applies an edit command to the diagram (if any)
 * @returns {{gesture: {current: Object}, movingEdgeId: ?string, send: (event: Object) => Object}}
 *   Gesture state, the edge whose end is being moved (if any) and a function that sends a gesture
 *   event and returns the next state
 */
export function useReconnectRelation(graph, apply) {
  const gesture = useRef(idle);
  const [movingEdgeId, setMovingEdgeId] = useState(null);
  const send = useCallback(
    (event) => {
      const next = reconnectRelation(gesture.current, event, graph);
      gesture.current = next.command ? { ...next, command: undefined } : next;
      setMovingEdgeId(next.state === "moving" ? next.edge : null);
      if (next.command) apply?.(next.command);
      return next;
    },
    [graph, apply],
  );
  return { gesture, movingEdgeId, send };
}
