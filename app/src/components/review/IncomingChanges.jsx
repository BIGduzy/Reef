import { useMemo } from "react";
import { isOwnChange } from "../../domain/diff";
import { canSerialize } from "../../domain/mermaid";
import { acceptChange, rejectChange } from "../../pipeline/review";
import { GraphView } from "../renderer/GraphView";
import { MermaidView } from "../renderer/MermaidView";
import { Loading } from "../ui/Loading";

/**
 * Changes made outside Reef to a diagram, drawn on one graph with the diagram, read-only
 *
 * What the change adds is green, what it removes is red, and a changed item is green with its
 * current version in red. Each change can be accepted or rejected in diagram types
 * that can be written back. A relation that comes or goes with one of its nodes is reviewed
 * with that node. Incoming text that doesn't parse shows its error, and a diagram
 * type without a graph shows the incoming diagram as Mermaid draws it.
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram with a review
 * @param {string} props.tabName Tab the diagram is open in
 * @returns {JSX.Element}
 */
export function IncomingChanges({ diagram, tabName }) {
  const { review } = diagram;
  const diff = review.diff;
  const canReview =
    !review.removed &&
    canSerialize(diagram.type) &&
    review.incoming?.type === diagram.type &&
    diff?.inputs.incoming === review.incoming &&
    diff?.inputs.graph === diagram.graph;
  const changes = useMemo(
    () =>
      diff?.positioned && {
        marks: diff.marks,
        before: diff.before,
        parts: diff.parts,
        actionsFor(kind, id) {
          const change = { kind, id };
          if (!canReview || !isOwnChange(diff, change)) return undefined;
          return {
            accept: () => acceptChange(tabName, change),
            reject: () => rejectChange(tabName, change),
          };
        },
      },
    [diff, canReview, tabName],
  );

  if (review.incoming?.error) {
    return (
      <p className="editor-error-banner">
        Can't parse the new text: {review.incoming.error.message}
      </p>
    );
  }
  if (changes) {
    return (
      <GraphView
        graph={diff.graph}
        positioned={diff.positioned}
        changes={changes}
      />
    );
  }
  if (review.incoming?.source !== undefined && !review.incoming.positioned) {
    return <MermaidView source={review.incoming.source} />;
  }
  return <Loading />;
}
