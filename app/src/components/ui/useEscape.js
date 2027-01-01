import { useEffect, useRef } from "react";

/**
 * Calls a function when Escape is pressed, also while a field has focus
 *
 * Nothing else gets the key press, so closing a menu doesn't also deselect what it is for.
 *
 * @param {() => void} onEscape Called when Escape is pressed
 * @param {boolean} [isActive] Whether to listen for the key
 * @returns {void}
 */
export function useEscape(onEscape, isActive = true) {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!isActive) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      latest.current();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [isActive]);
}
