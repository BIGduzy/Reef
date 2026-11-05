/**
 * Time in milliseconds the second click of a double-click must come within
 */
export const DOUBLE_CLICK_WINDOW_MS = 400;

/**
 * Waiting state, with no recent click
 */
export const waiting = { state: "waiting" };

/**
 * State machine that detects a double-click on one element
 *
 * The states are waiting and clickedOnce. A `click` event at time `at` in milliseconds goes to
 * clickedOnce. A second click within DOUBLE_CLICK_WINDOW_MS returns to waiting with `isDoubleClick`
 * set, and a later one starts over in clickedOnce. The browser's own dblclick event isn't used
 * because it is lost when a node or edge remounts between the two clicks.
 *
 * @param {Object} current Current state
 * @param {Object} event Event to handle
 * @returns {Object} Next state
 */
export function doubleClick(current, event) {
  if (event.type !== "click") return current;
  if (
    current.state === "clickedOnce" &&
    event.at - current.at < DOUBLE_CLICK_WINDOW_MS
  ) {
    return { ...waiting, isDoubleClick: true };
  }
  return { state: "clickedOnce", at: event.at };
}
