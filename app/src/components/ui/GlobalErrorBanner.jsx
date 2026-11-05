/**
 * Banner with an error message the user can dismiss
 *
 * @param {Object} props
 * @param {string} props.message Error message to show
 * @param {() => void} props.onDismiss Called when the user dismisses the banner
 * @returns {JSX.Element}
 */
export function GlobalErrorBanner({ message, onDismiss }) {
  return (
    <div className="global-error-banner">
      <span>{message}</span>
      <button
        className="global-error-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss error"
      >
        ×
      </button>
    </div>
  );
}
