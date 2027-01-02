import { useDiagramStore } from "../../stores/diagramStore";
import { ErrorBanner } from "../ui/ErrorBanner";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { Loading } from "../ui/Loading";
import { IncomingChanges } from "../review/IncomingChanges";
import { ReviewBar } from "../review/ReviewBar";
import { ViewportSync } from "../renderer/viewportSync";
import { DiagramSelector } from "./DiagramSelector";
import { FallbackStrategy } from "./FallbackStrategy";
import { GraphStrategy } from "./GraphStrategy";

const editorRegistry = {
  Flowchart: GraphStrategy,
  Class: GraphStrategy,
  Mindmap: GraphStrategy,
  "State diagram": GraphStrategy,
  C4: GraphStrategy,
  Model: GraphStrategy,
};

/**
 * Class name of the editor area around a diagram
 *
 * @param {Object} diagram Diagram that is shown
 * @returns {string}
 */
function diagramViewClassName(diagram) {
  if (diagram.status === "ready") return "editor-wrap editor-wrap-flow";
  return "editor-wrap";
}

/**
 * Message in place of a diagram that couldn't be drawn
 *
 * @param {Error} error Error thrown while drawing the diagram
 * @returns {JSX.Element}
 */
function drawError(error) {
  return (
    <p className="editor-error-banner" role="alert">
      Can't draw this diagram: {error.message ?? String(error)}. It is drawn
      again after the next change, such as an edit to its text.
    </p>
  );
}

/**
 * Part of the editor whose errors stay inside it, so the rest of the app keeps working
 *
 * It renders again when the diagram changes.
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram the part shows
 * @param {JSX.Element} props.children Part to render
 * @returns {JSX.Element}
 */
function DiagramErrorBoundary({ diagram, children }) {
  return (
    <ErrorBoundary resetKey={diagram} fallback={drawError}>
      {children}
    </ErrorBoundary>
  );
}

/**
 * Diagram with its editor, the spinner or error while it has no matched set, or the choice of
 * diagram type while nothing has parsed yet
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram to show
 * @param {string} props.tabName Tab the diagram is open in
 * @returns {JSX.Element}
 */
function DiagramView({ diagram, tabName }) {
  if (diagram.status === "loading") return <Loading />;
  if (diagram.status === "failed") return <ErrorBanner />;
  // Nothing has parsed yet, so there is no diagram to draw. Text typed in the source panel that
  // doesn't parse shows its error above the choice.
  if (diagram.review?.added)
    return <p className="editor-empty">New file on disk</p>;
  if (!diagram.type && !diagram.source.trim())
    return (
      <>
        <ErrorBanner />
        <DiagramSelector tabName={tabName} />
      </>
    );
  // A diagram type with no registered strategy isn't supported and resolves to the read-only
  // fallback, so every diagram still opens.
  const Strategy = editorRegistry[diagram.type] ?? FallbackStrategy;
  return (
    <Strategy
      key={diagram.view ?? tabName}
      diagram={diagram}
      tabName={tabName}
    />
  );
}

export function Editor() {
  const activeTab = useDiagramStore((state) => state.activeTab);
  const diagram = useDiagramStore((state) => state.diagrams[state.activeTab]);
  const projectStatus = useDiagramStore((state) => state.projectStatus);
  const projectError = useDiagramStore((state) => state.projectError);

  if (projectStatus === "opening") {
    return (
      <main className="editor-wrap">
        <Loading />
      </main>
    );
  }

  if (projectStatus === "failed") {
    return (
      <main className="editor-wrap">
        <p className="editor-empty">
          Can't read the working directory: {projectError}
        </p>
      </main>
    );
  }

  if (!activeTab || !diagram) {
    return (
      <main className="editor-wrap">
        <p className="editor-empty">No diagram open</p>
        <p className="editor-hint">Open one from the path at the top</p>
      </main>
    );
  }

  // A diagram with changes made outside Reef to review shows the diagram on the left, where it can
  // be edited, and the changes on the right. Both sides share one camera.
  if (diagram.review) {
    // The diagram is drawn on the layout of the changes, so the two line up.
    const diff = diagram.review.diff;
    const shown =
      diff?.currentPositioned && diff.inputs.graph === diagram.graph
        ? { ...diagram, positioned: diff.currentPositioned }
        : diagram;
    return (
      <main className="editor-wrap editor-wrap-flow editor-wrap-review">
        <ReviewBar diagram={diagram} tabName={activeTab} />
        <ViewportSync
          key={diagram.review.preview ?? diagram.view ?? activeTab}
          className="review-panes"
        >
          <section className="review-pane" aria-label="Diagram">
            <DiagramErrorBoundary diagram={diagram}>
              {diagram.review.preview ? (
                <p className="editor-empty">New view on disk</p>
              ) : (
                <DiagramView diagram={shown} tabName={activeTab} />
              )}
            </DiagramErrorBoundary>
          </section>
          <section className="review-pane" aria-label="Changes">
            <DiagramErrorBoundary diagram={diagram}>
              <IncomingChanges
                key={activeTab}
                diagram={diagram}
                tabName={activeTab}
              />
            </DiagramErrorBoundary>
          </section>
        </ViewportSync>
      </main>
    );
  }

  return (
    <main className={diagramViewClassName(diagram)}>
      <DiagramErrorBoundary diagram={diagram}>
        <DiagramView diagram={diagram} tabName={activeTab} />
      </DiagramErrorBoundary>
    </main>
  );
}
