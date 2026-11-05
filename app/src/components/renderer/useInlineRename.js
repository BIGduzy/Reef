import { useCallback, useRef, useState } from "react";
import { idle, inlineRename } from "../../editing/gestures/inlineRename";

/**
 * Drives the gesture of renaming a node or edge in place
 *
 * Sends gesture events to the inlineRename machine and applies the command it produces (if any).
 * The state is kept here rather than in the renamed element, because React Flow remounts nodes and
 * edges when the selection changes.
 *
 * @param {(command: Object) => void} [apply] Applies an edit command to the diagram (if any)
 * @returns {{current: Object, send: (event: Object) => void}} Gesture state and a function that
 *   sends a gesture event
 */
export function useInlineRename(apply) {
  const gesture = useRef(idle);
  const [current, setCurrent] = useState(idle);
  const send = useCallback(
    (event) => {
      const next = inlineRename(gesture.current, event);
      gesture.current = next;
      setCurrent(next);
      if (next.command) apply?.(next.command);
    },
    [apply],
  );
  return { current, send };
}
