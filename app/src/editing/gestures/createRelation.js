import { canAddNodeFrom, canConnect } from "../rules/canConnect";

/**
 * Distance in pixels the pointer moves before a press becomes a drag
 */
export const DRAG_THRESHOLD = 5;

/**
 * Idle state, with no drag in progress
 */
export const idle = { state: "idle" };

/**
 * State machine for dragging a new relation out of a node
 *
 * The states are idle, dragging and cancelled. A drag that makes a change returns to idle with the edit
 * command to apply. The events are these.
 * - `start` begins a drag from the node `nodeId`, once the pointer has moved DRAG_THRESHOLD pixels.
 * - `leaveOrigin` records that the pointer left the node the drag started from.
 * - `drop` ends over a node and adds a relation from `source` to `target` when it is allowed.
 * - `release` always comes last. Over empty canvas (`overNode` is false) it adds a new step after
 *   `source`, unless an end of an existing relation was moved (`reconnecting`) or the source has
 *   no room for another outgoing relation.
 * - `cancel` gives up the drag. What comes after it, until the release, changes nothing.
 *
 * @param {Object} current Current state
 * @param {Object} event Event to handle
 * @param {Object} graph Graph the relation is drawn in
 * @returns {Object} Next state, with the edit command to apply (if any)
 */
export function createRelation(current, event, graph) {
  if (current.state === "cancelled" && event.type !== "start")
    return event.type === "release" ? idle : current;
  switch (event.type) {
    case "start":
      return { state: "dragging", source: event.nodeId, hasLeftOrigin: false };

    case "leaveOrigin":
      return current.state === "dragging"
        ? { ...current, hasLeftOrigin: true }
        : current;

    case "drop": {
      const hasLeftOrigin =
        current.state === "dragging" && current.hasLeftOrigin;
      if (!canConnect(graph, event.source, event.target, { hasLeftOrigin }))
        return idle;
      return {
        ...idle,
        command: {
          kind: "addEdge",
          source: event.source,
          target: event.target,
        },
      };
    }

    case "release":
      if (
        event.reconnecting ||
        event.overNode ||
        !canAddNodeFrom(graph, event.source)
      )
        return idle;
      return {
        ...idle,
        command: { kind: "addNodeFrom", source: event.source },
      };

    case "cancel":
      return current.state === "dragging" ? { state: "cancelled" } : current;

    default:
      return current;
  }
}

/**
 * Whether the pointer has left the node the drag started from
 *
 * A relation back to that node is only allowed after this.
 *
 * @param {Object} current Current state
 * @returns {boolean}
 */
export function hasLeftOrigin(current) {
  return current.state === "dragging" && current.hasLeftOrigin;
}
