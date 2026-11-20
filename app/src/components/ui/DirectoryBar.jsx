import { useDiagramStore } from "../../stores/diagramStore";

/**
 * Name of the working directory, the last part of its path
 *
 * @param {string} projectPath Path of the working directory
 * @returns {string}
 */
function workingDirectoryName(projectPath) {
  return projectPath.split("/").filter(Boolean).at(-1) || "/";
}

/**
 * Path of a directory from the working directory, with the directories it is in muted
 *
 * @param {Object} props
 * @param {string} props.directory Directory relative to the working directory, empty for the working directory itself
 * @param {string} props.projectPath Path of the working directory
 * @returns {JSX.Element}
 */
function DirectoryLabel({ directory, projectPath }) {
  const parts = [
    workingDirectoryName(projectPath),
    ...directory.split("/").filter(Boolean),
  ];
  return (
    <span>
      {parts.length > 1 && (
        <span className="directory-parent">
          {parts.slice(0, -1).join("/")}/
        </span>
      )}
      {parts.at(-1)}
    </span>
  );
}

/**
 * Bar with a tab for each directory with diagrams
 *
 * Each tab shows the directory's path from the working directory, so subdirectories show the
 * directories they are in. Clicking a directory shows its diagrams in the tab bar below it.
 *
 * @returns {JSX.Element}
 */
export function DirectoryBar() {
  const directories = useDiagramStore((state) => state.directories);
  const activeDirectory = useDiagramStore((state) => state.activeDirectory);
  const projectPath = useDiagramStore((state) => state.projectPath);
  const setActiveDirectory = useDiagramStore(
    (state) => state.setActiveDirectory,
  );

  return (
    <nav className="tabbar directorybar" aria-label="Directories">
      {directories.map((directory) => (
        <button
          key={directory}
          type="button"
          className={directory === activeDirectory ? "tab is-active" : "tab"}
          onClick={() => setActiveDirectory(directory)}
        >
          <DirectoryLabel directory={directory} projectPath={projectPath} />
        </button>
      ))}
    </nav>
  );
}
