/**
 * Idle state, with no tab being dragged
 */
export const idle = { state: "idle" };

/**
 * State machine for reordering tabs by dragging one over the others
 *
 * The states are idle and dragging. A state can carry an effect for the caller to run. The events
 * are these.
 * - `dragStart` starts dragging a `tab`, with an effect that activates it.
 * - `dragEnter` over another `tab` has an effect that moves the dragged tab to that tab's place.
 *   Entering the dragged tab itself has no effect.
 * - `dragEnd` returns to idle.
 *
 * @param {Object} current Current state
 * @param {Object} event Event to handle
 * @returns {Object} Next state, with the effect to run (if any)
 */
export function tabDrag(current, event) {
  switch (event.type) {
    case "dragStart":
      return {
        state: "dragging",
        tab: event.tab,
        effect: { kind: "activate", tab: event.tab },
      };
    case "dragEnter":
      if (current.state !== "dragging" || event.tab === current.tab)
        return { state: current.state, tab: current.tab };
      return {
        state: "dragging",
        tab: current.tab,
        effect: { kind: "reorder", from: current.tab, to: event.tab },
      };
    case "dragEnd":
      return idle;
    default:
      return current;
  }
}
