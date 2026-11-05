/**
 * Spinner shown while a diagram is rendering
 *
 * @returns {JSX.Element}
 */
export function Loading() {
  return (
    <div className="editor-loading">
      <span className="spinner" aria-hidden="true"></span>
      <p className="editor-empty">Rendering…</p>
    </div>
  );
}
