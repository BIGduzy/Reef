import { ExternalLink } from "./ExternalLink";
import { selectView } from "../../pipeline/review";
import { useDiagramStore } from "../../stores/diagramStore";

/** Switches the view of a document without leaving its review
 * @returns {JSX.Element}
 */
export function ViewPicker() {
  const d = useDiagramStore((s) => s.diagrams[s.activeTab]);
  if (!d) return null;
  const views = d.review?.views ?? d.views ?? [];
  const shown = d.review?.preview ?? d.view;
  const home = views[0];
  const back = d.viewPath?.findLast(
    (id) => id !== shown && views.some((v) => v.id === id),
  );
  const disabled = d.review?.deciding || d.refreshing;
  const graph = d.review?.preview ? d.review.incoming?.graph : d.graph;
  const generated = d.document.readOnly[graph?.origin?.file];
  return (
    <>
      <span className="view-owner">{d.document.title}</span>
      {views.length > 1 && (
        <nav
          className="view-navigation"
          aria-label="Diagram navigation"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="button"
            aria-label="Back"
            title={
              back
                ? "Back to " + views.find((v) => v.id === back).title
                : "Back"
            }
            disabled={disabled || !back}
            onClick={() => selectView(d.document.id, back)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            className="button"
            aria-label="Overview"
            title={"Overview · " + home.title}
            disabled={disabled || shown === home.id}
            onClick={() => selectView(d.document.id, home.id)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10 12 3l9 7v11h-7v-7h-4v7H3z" />
            </svg>
          </button>
        </nav>
      )}
      <select
        aria-label="View"
        className="view-picker"
        value={shown ?? ""}
        disabled={disabled}
        onChange={(event) => selectView(d.document.id, event.target.value)}
      >
        {views.map((view) => (
          <option key={view.id} value={view.id}>
            {view.title}
            {view.added && " (new)"}
          </option>
        ))}
      </select>
      {graph && graph.view === shown && (
        <ExternalLink link={graph.primaryLink} />
      )}
      {generated && (
        <span className="view-owner" title={generated.reason}>
          Read-only view
        </span>
      )}
    </>
  );
}
