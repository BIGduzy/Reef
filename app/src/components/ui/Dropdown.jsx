import { useEffect, useRef, useState } from "react";
import { useEscape } from "./useEscape";

/**
 * Dropdown that opens a list of options above it
 *
 * Clicking outside the dropdown or pressing Escape closes it.
 *
 * @param {Object} props
 * @param {string} props.value Value of the selected option
 * @param {{value: string, label: string, disabled?: boolean, title?: string}[]} props.options
 * Options to pick from
 * @param {(value: string) => void} props.onChange Called with the value the user picks
 * @returns {JSX.Element}
 */
export function Dropdown({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return undefined;

    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEscape(() => setOpen(false), open);

  return (
    <div className="dropdown" ref={rootRef}>
      <button
        type="button"
        className="dropdown-trigger"
        onClick={() => setOpen((o) => !o)}
      >
        {selected?.label ?? value}
        <span className="dropdown-caret">▾</span>
      </button>
      {open && (
        <ul className="dropdown-menu dropdown-menu-up" role="listbox">
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                className={
                  option.value === value
                    ? "dropdown-option is-selected"
                    : "dropdown-option"
                }
                disabled={option.disabled}
                title={option.title}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
