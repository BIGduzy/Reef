import { useDiagramStore } from "../../stores/diagramStore";
import { Logo } from "./Logo";

/**
 * Bar at the top of the app with the logo and the project path
 *
 * Double clicking the project path edits it. Enter or leaving the field saves it.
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
        <div className="appbar-path" onDoubleClick={startEditPath}>
          {projectPath}
        </div>
      )}
    </header>
  );
}
