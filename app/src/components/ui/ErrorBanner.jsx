import { useDiagramStore } from "../../stores/diagramStore";

const ERROR_PREFIX = {
  parse: "Can't parse",
  layout: "Can't lay out",
  edit: "Edit refused",
  write: "Can't save",
  delete: "Can't delete",
};

/**
 * Banner with the error of the active diagram (if any)
 *
 * @returns {JSX.Element|null}
 */
export function ErrorBanner() {
  const error = useDiagramStore(
    (state) => state.diagrams[state.activeTab]?.error,
  );
  if (!error) return null;
  return (
    <p className="editor-error-banner">
      {ERROR_PREFIX[error.kind]}: {error.message}
    </p>
  );
}
