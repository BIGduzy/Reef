import { useEffect, useRef } from "react";

/**
 * Whether an element is a field text can be typed in
 *
 * @param {EventTarget} target Element
 * @returns {boolean}
 */
const isField = (target) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

/**
 * Text with a pressed key added to it
 *
 * @param {string} text Text so far
 * @param {string} key Key that was pressed
 * @returns {string}
 */
function withKey(text, key) {
  if (key === "Backspace") return text.slice(0, -1);
  return key.length === 1 ? text + key : text;
}

/**
 * Keeps what the user types while the field to rename something isn't there yet
 *
 * A new node is only drawn once it is laid out. What is typed before that goes into its field as
 * soon as the field has focus, and an Enter among it sets the name. Keys after that Enter are
 * pressed again once the name is set, so they do what they would have done. Escape cancels the
 * rename.
 *
 * @param {Object} options
 * @param {boolean} options.isRenaming Whether something with a field of its own is renamed
 * @param {() => void} options.cancel Cancels the rename
 * @returns {void}
 */
export function useTypeAhead({ isRenaming, cancel }) {
  // The listeners read the latest options, so they see a rename that has only just started.
  const latest = useRef(null);
  latest.current = { isRenaming, cancel };
  // Keys typed so far, as text, whether Enter ended it and the keys after that, or null when nothing
  // was typed.
  const typed = useRef(null);
  // Keys to press again, the one that is being pressed again (if any), and the timer of the next one.
  const waiting = useRef([]);
  const replayed = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    if (isRenaming) return;
    typed.current = null;
    const pressNext = () => {
      timer.current = null;
      const key = waiting.current.shift();
      if (!key) return;
      const target = document.activeElement ?? document.body;
      replayed.current = new KeyboardEvent("keydown", {
        ...key,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(replayed.current);
      replayed.current = null;
      // A made up key press types nothing by itself.
      if (isField(target) && key.key.length === 1)
        target.setRangeText(
          key.key,
          target.selectionStart,
          target.selectionEnd,
          "end",
        );
      // The next key waits until what this one did is rendered.
      if (waiting.current.length > 0) timer.current = setTimeout(pressNext);
    };
    if (waiting.current.length > 0) timer.current ??= setTimeout(pressNext);
  }, [isRenaming]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = { key: event.key, shiftKey: event.shiftKey };
      // A key pressed while others are still pressed again comes after those.
      if (waiting.current.length > 0 && event !== replayed.current) {
        event.preventDefault();
        event.stopPropagation();
        waiting.current.push(key);
        return;
      }
      if (!latest.current.isRenaming || isField(event.target)) return;
      if (document.querySelector("[data-in-place-field]")) return;
      // The shortcuts don't get the key.
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        typed.current = null;
        latest.current.cancel();
        return;
      }
      typed.current ??= { text: "", isDone: false, after: [] };
      if (typed.current.isDone) typed.current.after.push(key);
      else if (event.key === "Enter" && !event.shiftKey)
        typed.current.isDone = true;
      else typed.current.text = withKey(typed.current.text, event.key);
    };
    const onFocus = ({ target }) => {
      const { text, isDone, after } = typed.current ?? {};
      typed.current = null;
      if (!isField(target)) return;
      if (text) target.value = text;
      if (!isDone) return;
      // The blur has to come after the field's own focus handling.
      queueMicrotask(() => {
        waiting.current = [...after, ...waiting.current];
        target.blur();
      });
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
}
