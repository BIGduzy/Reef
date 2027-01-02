import { useEffect, useState } from "react";
import { useDiagramStore } from "../stores/diagramStore";
import { AppBar } from "./ui/AppBar";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { GlobalErrorBanner } from "./ui/GlobalErrorBanner";
import { TabBar } from "./ui/TabBar";
import { Editor } from "./editor/Editor";
import { SourcePanel } from "./ui/SourcePanel";
import { StatusBar } from "./ui/StatusBar";

/**
 * Message of an uncaught error or unhandled promise rejection
 *
 * @param {ErrorEvent|PromiseRejectionEvent} event Error or rejection event from the window
 * @returns {string}
 */
function errorMessage(event) {
  const source = event.reason ?? event.error;
  return source?.message ?? event.message ?? String(source ?? event);
}

/**
 * Whether an error event is the browser's warning that resize notifications were held back a frame
 *
 * The warning means nothing failed, so it gets no banner.
 *
 * @param {ErrorEvent|PromiseRejectionEvent} event Error or rejection event from the window
 * @returns {boolean}
 */
function isResizeObserverWarning(event) {
  return event.message?.startsWith("ResizeObserver loop") ?? false;
}

/**
 * The app with its bars, panels and editor
 *
 * Shows a banner for uncaught errors and unhandled promise rejections until the user dismisses it.
 *
 * @returns {JSX.Element}
 */
function App() {
  const manage = useDiagramStore((s) => s.can?.manage ?? true);
  const warning = useDiagramStore((s) =>
    s.projectStatus === "open" ? s.projectError : null,
  );
  const [error, setError] = useState(null);

  useEffect(() => {
    const onError = (event) => {
      if (isResizeObserverWarning(event)) return;
      setError(errorMessage(event));
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onError);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onError);
    };
  }, []);

  return (
    <ErrorBoundary>
      {error && (
        <GlobalErrorBanner message={error} onDismiss={() => setError(null)} />
      )}
      <AppBar />
      {warning && <p role="alert">{warning}</p>}
      {manage && <TabBar />}
      <div className="editor-row">
        <SourcePanel />
        <Editor />
      </div>
      <StatusBar />
    </ErrorBoundary>
  );
}

export default App;
