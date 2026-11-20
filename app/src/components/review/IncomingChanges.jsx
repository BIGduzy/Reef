import { useMemo } from "react";
import { canSerialize } from "../../domain/mermaid";
import { acceptChange } from "../../pipeline/review";
import { GraphView } from "../renderer/GraphView";
import { MermaidView } from "../renderer/MermaidView";
import { Loading } from "../ui/Loading";

/**
 * Changes made outside Reef to a diagram, drawn on one graph with the diagram, read-only
 *
 * What the change adds is green, what it removes is red, and a changed item is green with its
 * current version in red. Each change has a button that accepts it into the diagram, for diagram
 * types that can be written back. A relation that comes or goes with one of its nodes is accepted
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
  const canAcceptChanges = !review.removed && canSerialize(diagram.type);
  const changes = useMemo(
    () =>
      diff?.positioned && {
        graph: diff.graph,
        marks: diff.marks,
        before: diff.before,
        parts: diff.parts,
        onAccept: canAcceptChanges
          ? (change) => acceptChange(tabName, change)
          : undefined,
      },
    [diff, canAcceptChanges, tabName],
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
