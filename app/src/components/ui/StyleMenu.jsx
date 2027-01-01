import { useEffect, useRef, useState } from "react";
import { useEscape } from "./useEscape";

const COMMIT_DEBOUNCE_MS = 300;

// Colors a style class has.
const CLASS_FIELDS = [
  { key: "fill", name: "Fill", fallback: "#ffffff" },
  { key: "color", name: "Text", fallback: "#000000" },
];

/**
 * Menu with color pickers, for the fill and the text unless it is given others
 *
 * Changes are committed after a short pause, because a native color input fires onChange
 * continuously while the user drags inside the picker. Clicking outside the menu or pressing
 * Escape closes it.
 *
 * @param {Object} props
 * @param {Object} props.style Current style
 * @param {{key: string, name: string, fallback: string}[]} [props.fields] Colors to pick, each with
 * its key in the style, its name, and the color shown when the style has none
 * @param {(style: Object) => void} props.onChangeStyle Called with the new style
 * @param {() => void} props.onClose Called when the user closes the menu
 * @param {JSX.Element} [props.children] What the menu shows after the pickers (if any)
 * @returns {JSX.Element}
 */
export function StyleMenu({
  style,
  fields = CLASS_FIELDS,
  onChangeStyle,
  onClose,
  children,
}) {
  const menuRef = useRef(null);
  const commitTimerRef = useRef(null);
  const [localStyle, setLocalStyle] = useState(style);

  useEffect(() => {
    setLocalStyle(style);
  }, [style]);

  useEffect(() => {
    const onDocumentClick = (event) => {
      if (!menuRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener("mousedown", onDocumentClick);
    return () => document.removeEventListener("mousedown", onDocumentClick);
  }, [onClose]);

  useEscape(onClose);

  const applyChange = (nextStyle) => {
    setLocalStyle(nextStyle);
    clearTimeout(commitTimerRef.current);
    commitTimerRef.current = setTimeout(
      () => onChangeStyle(nextStyle),
      COMMIT_DEBOUNCE_MS,
    );
  };

  return (
    <div
      ref={menuRef}
      className="class-style-menu"
      onClick={(event) => event.stopPropagation()}
    >
      {fields.map(({ key, name, fallback }) => (
        <label key={key}>
          {name}
          <input
            type="color"
            value={localStyle[key] ?? fallback}
            onChange={(event) =>
              applyChange({ ...localStyle, [key]: event.target.value })
            }
          />
        </label>
      ))}
      {children}
    </div>
  );
}
