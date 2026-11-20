import { useDiagramStore } from "../../stores/diagramStore";
import { Breadcrumb } from "./Breadcrumb";
import { Logo } from "./Logo";

/**
 * Bar at the top of the app with the logo and the path of the active diagram
 *
 * Double clicking the working directory in the path edits the working directory's path. Enter or
 * leaving the field saves it.
 *
 * @returns {JSX.Element}
 */
export function AppBar() {
  const projectPath = useDiagramStore((state) => state.projectPath);
  const isEditingPath = useDiagramStore((state) => state.isEditingPath);
  const startEditPath = useDiagramStore((state) => state.startEditPath);
  const setProjectPath = useDiagramStore((state) => state.setProjectPath);

  return (
    <header className="appbar">
      <div className="appbar-brand">
        <Logo className="appbar-logo" />
        <span className="appbar-name">Reef</span>
      </div>
      {isEditingPath ? (
        <input
          className="appbar-path-input"
          defaultValue={projectPath}
          autoFocus
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.target.blur();
          }}
          onBlur={(event) => setProjectPath(event.target.value)}
        />
      ) : (
        <Breadcrumb onEditPath={startEditPath} />
      )}
    </header>
  );
}
