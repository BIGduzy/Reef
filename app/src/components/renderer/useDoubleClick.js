import { doubleClick, waiting } from "../../editing/gestures/doubleClick";

// Click timing by element id. It's kept outside the component, because React Flow remounts nodes
// and edges when the selection changes. The browser's own double-click isn't reliable either,
// because the clicked element can be replaced between the two clicks.
const clicksByKey = new Map();

/**
 * Click handler that detects a double-click on an element
 *
 * @param {string} key Id of the clicked element
 * @param {() => void} onDoubleClick Called when the element is double-clicked
 * @returns {() => void} Click handler
 */
export function useDoubleClick(key, onDoubleClick) {
  return () => {
    const next = doubleClick(clicksByKey.get(key) ?? waiting, {
      type: "click",
      at: performance.now(),
    });
    clicksByKey.set(key, next);
    if (next.isDoubleClick) onDoubleClick();
  };
}
