import { sourceRows } from "../../domain/diff/sourceRows";
import { openSource } from "../../pipeline/openSource";
import { acceptChange, rejectChange, selectView } from "../../pipeline/review";

/** Source changes and conflicts across all views of a document
 * @param {Object} props
 * @param {Object} props.diagram Draft and review
 * @param {string} props.tabName Document id
 * @returns {JSX.Element}
 */
export function ChangeList({ diagram, tabName }) {
  const { review } = diagram;
  const views = review.views ?? diagram.views;
  return (
    <section className="change-list" aria-label="All changes">
      {review.changes.map((c) => (
        <article key={c.id} className={c.conflicts.length ? "conflict" : ""}>
          <strong>{c.title}</strong>
          <span className="change-location">
            {diagram.document?.can?.sourceFiles &&
            c.paths.length === 1 &&
            c.paths[0] in diagram.text ? (
              <button
                type="button"
                className="source-link"
                onClick={() => {
                  const [file] = c.paths;
                  const row = sourceRows(review, file, diagram.text[file]).find(
                    (r) => r.choices.includes(c),
                  );
                  openSource(tabName, {
                    file,
                    line: row ? row.fromLine + 1 : c.line,
                  });
                }}
              >
                {c.paths[0]}
                {c.line && ":" + c.line}
              </button>
            ) : (
              <>
                {c.paths.join(", ")}
                {c.line && ":" + c.line}
              </>
            )}
          </span>
          {!!c.conflicts.length && <p>Conflict with your draft</p>}
          {c.blockedBy && <p>Requires a rejected change · {c.blockedBy}</p>}
          {c.parts.map((part, i) => (
            <div key={i} className="change-part">
              <small>{part.name}</small>
              {part.before !== null && <del>{part.before}</del>}
              {part.after !== null && <ins>{part.after}</ins>}
            </div>
          ))}
          {c.conflicts.map((h) => (
            <div key={h.id}>
              Draft · {h.title}
              {h.parts.map((part, i) => (
                <code key={i}>{part.after ?? "Deleted"}</code>
              ))}
            </div>
          ))}
          <div className="affected-views">
            {views
              ?.filter((v) => c.items.some((item) => item.view === v.id))
              .map((v) => (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => selectView(tabName, v.id)}
                >
                  {v.title}
                  {v.added && " (new)"}
                </button>
              ))}
          </div>
          <div className="change-actions">
            <button
              type="button"
              disabled={review.deciding || review.loading}
              onClick={() => rejectChange(tabName, c)}
            >
              Reject
            </button>
            <button
              type="button"
              disabled={
                review.deciding ||
                review.loading ||
                !!c.blockedBy ||
                !!review.incoming?.error
              }
              onClick={() => acceptChange(tabName, c)}
            >
              {c.conflicts.length ? "Take incoming" : "Accept"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
