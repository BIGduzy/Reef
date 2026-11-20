/**
 * Button that accepts one change of a diff
 *
 * The click doesn't reach the canvas, so it doesn't select or pan.
 *
 * @param {Object} props
 * @param {() => void} props.onAccept Called when the user accepts the change
 * @param {string} [props.className] Extra class name that places the button (if any)
 * @returns {JSX.Element}
 */
export function AcceptChangeButton({ onAccept, className }) {
  return (
    <button
      type="button"
      className={["diff-accept nodrag nopan", className]
        .filter(Boolean)
        .join(" ")}
      title="Accept this change"
      aria-label="Accept this change"
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onAccept();
      }}
    >
      ✓
    </button>
  );
}
