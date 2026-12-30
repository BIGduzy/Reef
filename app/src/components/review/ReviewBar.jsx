import { acceptReview, rejectReview } from "../../pipeline/review";
import { canAcceptReview } from "../../stores/diagramStore";

/**
 * Number of added and removed lines of a review
 *
 * @param {Object} diff Differences of the review
 * @returns {{added: number, removed: number}}
 */
function lineCounts(diff) {
  const counts = { added: 0, removed: 0 };
  for (const line of diff.lines) {
    if (line.kind !== "kept") counts[line.kind]++;
  }
  return counts;
}

/**
 * Tooltip of the accept button
 *
 * @param {Object} review Review of the diagram
 * @param {boolean} canAccept Whether the incoming side can be accepted
 * @returns {string}
 */
function acceptTitle(review, canAccept) {
  if (review.incoming?.rejecting) return "Updating the diagram";
  if (!canAccept) return "The new text doesn't parse yet";
  if (review.removed) return "Remove the diagram";
  return "Accept all remaining changes";
}

/**
 * Bar above a diagram with changes made outside Reef, to accept or reject all of them
 *
 * Says what happened to the file and how many lines were added and removed. Rejecting keeps the
 * diagram as it is, with the changes accepted one by one, and writes it to the file.
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram with a review
 * @param {string} props.tabName Tab the diagram is open in
 * @returns {JSX.Element}
 */
export function ReviewBar({ diagram, tabName }) {
  const { review } = diagram;
  const counts = review.diff ? lineCounts(review.diff) : null;
  const canAccept = canAcceptReview(diagram);

  return (
    <div className="review-bar" role="region" aria-label="Review changes">
      <span className="review-bar-title">
        {review.removed ? "Deleted outside Reef" : "Changed outside Reef"}
      </span>
      {counts && (
        <span className="review-bar-counts">
          <span className="review-count-added">+{counts.added}</span>
          <span className="review-count-removed">−{counts.removed}</span>
        </span>
      )}
      <span className="review-bar-actions">
        <button
          type="button"
          className="review-reject"
          title={
            review.removed
              ? "Write the file back"
              : "Keep the diagram as it is and write it to the file"
          }
          onClick={() => rejectReview(tabName)}
        >
          Reject all
        </button>
        <button
          type="button"
          className="review-accept"
          disabled={!canAccept}
          title={acceptTitle(review, canAccept)}
          onClick={() => acceptReview(tabName)}
        >
          Accept all
        </button>
      </span>
    </div>
  );
}
