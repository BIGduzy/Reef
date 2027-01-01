import { useEffect, useRef } from "react";

/**
 * Text field of an inspector
 *
 * Enter or leaving the field sets the text, and Escape puts back what it was. A multi-line field
 * takes a new line with Shift+Enter. React Flow's pane stops a click on it from blurring the field,
 * so typed text is also set when the inspector closes or moves to something else.
 *
 * Give it a key with the id of what it is for and the value, so it starts again when either changes.
 *
 * @param {Object} props
 * @param {string} props.label Name of the field
 * @param {string|null} props.value Text it has (if any)
 * @param {string} [props.placeholder] Text shown while it is empty (if any)
 * @param {boolean} [props.multiline] Whether the text can have more than one line
 * @param {(value: string) => void} props.onSet Called with the typed text, trimmed, when it changed
 * @returns {JSX.Element}
 */
export function InspectorTextField({
  label,
  value,
  placeholder,
  multiline = false,
  onSet,
}) {
  const initial = value ?? "";
  const draft = useRef(initial);
  // Text that is already set, so it isn't set again when the field goes away.
  const last = useRef(initial.trim());
  const set = useRef(onSet);
  set.current = onSet;
  const commit = () => {
    const text = draft.current.trim();
    if (text === last.current) return;
    last.current = text;
    set.current(text);
  };
  const commitOnClose = useRef(commit);
  commitOnClose.current = commit;
  useEffect(() => () => commitOnClose.current(), []);

  const Field = multiline ? "textarea" : "input";
  return (
    <label className="inspector-text-field">
      <span>{label}</span>
      <Field
        defaultValue={initial}
        placeholder={placeholder}
        rows={multiline ? 1 : undefined}
        className="nowheel"
        onChange={(event) => {
          draft.current = event.target.value;
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.target.blur();
          }
          if (event.key === "Escape") {
            draft.current = initial;
            event.target.value = initial;
            event.target.blur();
          }
        }}
        onBlur={commit}
      />
    </label>
  );
}
