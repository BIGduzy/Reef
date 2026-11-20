import { useEffect, useState } from "react";
import { AppBar } from "./ui/AppBar";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { GlobalErrorBanner } from "./ui/GlobalErrorBanner";
import { DirectoryBar } from "./ui/DirectoryBar";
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
 * The app with its bars, panels and editor
 *
 * Shows a banner for uncaught errors and unhandled promise rejections until the user dismisses it.
 *
 * @returns {JSX.Element}
 */
function App() {
  const [error, setError] = useState(null);

  useEffect(() => {
    const onError = (event) => setError(errorMessage(event));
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
      <DirectoryBar />
      <TabBar />
      <div className="editor-row">
        <SourcePanel />
        <Editor />
      </div>
      <StatusBar />
    </ErrorBoundary>
  );
}

export default App;
