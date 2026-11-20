import { useDiagramStore } from "../../stores/diagramStore";
import { ErrorBanner } from "../ui/ErrorBanner";
import { Loading } from "../ui/Loading";
import { FallbackStrategy } from "./FallbackStrategy";
import { FlowchartClassStrategy } from "./FlowchartClassStrategy";

const editorRegistry = {
  Flowchart: FlowchartClassStrategy,
  Class: FlowchartClassStrategy,
};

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

  if (diagram.status === "loading") {
    return (
      <main className="editor-wrap">
        <Loading />
      </main>
    );
  }

  if (diagram.status === "failed") {
    return (
      <main className="editor-wrap">
        <ErrorBanner />
      </main>
    );
  }

  // A diagram type with no registered strategy isn't supported and resolves to the read-only
  // fallback, so every diagram still opens.
  const Strategy = editorRegistry[diagram.type] ?? FallbackStrategy;

  return (
    <main className="editor-wrap editor-wrap-flow">
      <Strategy key={activeTab} diagram={diagram} tabName={activeTab} />
    </main>
  );
}
