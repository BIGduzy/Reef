import { canConnect } from "../rules/canConnect";

/**
 * Idle state, with no relation end being moved
 */
export const idle = { state: "idle" };

/**
 * End of a relation that is nearest to a point
 *
 * @param {{x: number, y: number}[]} points Points of the relation's line, from source to target
 * @param {{x: number, y: number}} point Point to measure from
 * @returns {"source" | "target"}
 */
export function nearestEnd(points, point) {
  const first = points[0];
  const last = points[points.length - 1];
  const toFirst = Math.hypot(point.x - first.x, point.y - first.y);
  const toLast = Math.hypot(point.x - last.x, point.y - last.y);
  return toFirst < toLast ? "source" : "target";
}

/**
 * State machine for moving one end of an existing relation by dragging its line
 *
 * The states are idle, pressed and moving. The events are these.
 * - `grab` is a press on the line of the relation `edge`, with the line's `points` and the pressed
 *   `point`. It goes to pressed and picks up the end nearest to the press.
 * - `start` goes from pressed to moving once the drag begins.
 * - `drop` over a node while moving sets the relation's new `source` and `target` when that is
 *   allowed, and keeps moving with the edit command. A refused drop changes nothing.
 * - `cancel` gives up the drag, so a drop after it changes nothing.
 * - `end` always comes last and returns to idle.
 *
 * @param {Object} current Current state
 * @param {Object} event Event to handle
 * @param {Object} graph Graph the relation is in
 * @returns {Object} Next state, with the edit command to apply (if any)
 */
export function reconnectRelation(current, event, graph) {
  switch (current.state) {
    case "idle":
    case "pressed":
      if (event.type === "grab")
        return {
          state: "pressed",
          edge: event.edge,
          end: nearestEnd(event.points, event.point),
        };
      if (current.state === "pressed" && event.type === "start")
        return { state: "moving", edge: current.edge };
      if (event.type === "end") return idle;
      return current;

    case "moving":
      if (event.type === "drop") {
        if (
          !canConnect(graph, event.source, event.target, {
            movingEdgeId: current.edge,
          })
        )
          return current;
        return {
          ...current,
          command: {
            kind: "setEdgeEndpoints",
            edge: current.edge,
            source: event.source,
            target: event.target,
          },
        };
      }
      if (event.type === "end" || event.type === "cancel") return idle;
      return current;

    default:
      return current;
  }
}
