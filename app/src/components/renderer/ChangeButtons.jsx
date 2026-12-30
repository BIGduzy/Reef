/**
 * Buttons to accept or reject a single change without selecting it or panning the canvas
 *
 * @param {Object} props
 * @param {{accept: () => void, reject: () => void}} props.actions Decisions for this change
 * @param {string} [props.className] Extra class name that places the buttons (if any)
 * @returns {JSX.Element}
 */
export function ChangeButtons({ actions, className }) {
  return (
    <span
      className={["diff-actions nodrag nopan", className]
        .filter(Boolean)
        .join(" ")}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className="diff-accept"
        title="Accept this change"
        aria-label="Accept this change"
        onClick={actions.accept}
      >
        ✓
      </button>
      <button
        type="button"
        className="diff-reject"
        title="Reject this change"
        aria-label="Reject this change"
        onClick={actions.reject}
      >
        ×
      </button>
    </span>
  );
}
