/**
 * Marker for a diagram with changes made outside Reef to review
 *
 * @returns {JSX.Element}
 */
export function ReviewMarker() {
  return (
    <span
      className="review-marker"
      title="Changes to review"
      aria-label="Changes to review"
    ></span>
  );
}
