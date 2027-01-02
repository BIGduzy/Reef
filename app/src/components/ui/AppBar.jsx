import { useRef, useState } from "react";
import { switchProject } from "../../pipeline/openProject";
import { useDiagramStore } from "../../stores/diagramStore";
import { Breadcrumb } from "./Breadcrumb";
import { ViewPicker } from "./ViewPicker";
import { Logo } from "./Logo";

/**
 * Bar at the top of the app with the logo and the path of the active diagram
 *
 * Double clicking the working directory in the path edits it. Enter or leaving the field opens the
 * folder typed, which may start with ~ or be relative to the working directory, and Escape keeps
 * the current one. A folder that can't be opened keeps the field open with the reason.
 *
 * @returns {JSX.Element}
 */
export function AppBar() {
  const manage = useDiagramStore((state) => state.can?.manage ?? true);
  const projectPath = useDiagramStore((state) => state.projectPath);
  const isEditingPath = useDiagramStore((state) => state.isEditingPath);
  const startEditPath = useDiagramStore((state) => state.startEditPath);
  const stopEditPath = useDiagramStore((state) => state.stopEditPath);
  const [pathError, setPathError] = useState(null);
  // Whether Escape cancelled the edit, so leaving the field doesn't open the path after all.
  const isCancelled = useRef(false);

  const stop = () => {
    setPathError(null);
    stopEditPath();
  };
  const openTyped = async (typed) => {
    const path = typed.trim();
    if (!path || path === projectPath) return stop();
    try {
      await switchProject(path);
      stop();
    } catch (error) {
      setPathError(error.message);
    }
  };

  return (
    <header className="appbar">
      <div className="appbar-brand">
        <Logo className="appbar-logo" />
        <span className="appbar-name">Reef</span>
      </div>
      {!manage ? (
        <ViewPicker />
      ) : isEditingPath ? (
        <>
          <input
            className="appbar-path-input"
            aria-label="Folder to open"
            aria-invalid={pathError ? true : undefined}
            defaultValue={projectPath}
            autoFocus
            onFocus={(event) => {
              isCancelled.current = false;
              event.target.select();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.target.blur();
              if (event.key === "Escape") {
                isCancelled.current = true;
                stop();
              }
            }}
            onBlur={(event) => {
              if (!isCancelled.current) openTyped(event.target.value);
            }}
          />
          {pathError && (
            <span className="appbar-path-error" role="alert">
              {pathError}
            </span>
          )}
        </>
      ) : (
        <Breadcrumb onEditPath={startEditPath} />
      )}
    </header>
  );
}
