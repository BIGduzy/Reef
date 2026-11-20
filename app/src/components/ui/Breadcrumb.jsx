import { useCallback, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  directoryOf,
  fileNameOf,
  stripExt,
  useDiagramStore,
} from "../../stores/diagramStore";
import { deleteDiagram } from "../../pipeline/deleteDiagram";
import { DiagramBrowser } from "./DiagramBrowser";
import { TrashIcon } from "./icons";

/**
 * Segments of the breadcrumb for a diagram
 *
 * The first segment is the working directory, then each directory the diagram is in, then the
 * diagram itself. Each segment knows the directory it browses.
 *
 * @param {string} projectPath Path of the working directory
 * @param {string} [activePath] Path of the active diagram (if any)
 * @returns {{label: string, directory: string, isDiagram: boolean}[]}
 */
function breadcrumbSegments(projectPath, activePath) {
  const root = projectPath.split("/").filter(Boolean).at(-1) || "/";
  const segments = [{ label: root, directory: "", isDiagram: false }];
  if (!activePath) return segments;
  const parts = directoryOf(activePath).split("/").filter(Boolean);
  parts.forEach((part, i) =>
    segments.push({
      label: part,
      directory: parts.slice(0, i + 1).join("/"),
      isDiagram: false,
    }),
  );
  segments.push({
    label: stripExt(fileNameOf(activePath)),
    directory: directoryOf(activePath),
    isDiagram: true,
  });
  return segments;
}

/**
 * Button that deletes a diagram after the user confirms it
 *
 * @param {Object} props
 * @param {string} props.path Path of the diagram
 * @returns {JSX.Element}
 */
function DeleteDiagramButton({ path }) {
  const [isConfirming, setConfirming] = useState(false);
  const name = stripExt(fileNameOf(path));

  if (isConfirming) {
    return (
      <span className="breadcrumb-confirm">
        <span>Delete {name}?</span>
        <button
          type="button"
          className="diagram-browser-confirm"
          onClick={() => {
            setConfirming(false);
            deleteDiagram(path);
          }}
        >
          Delete
        </button>
        <button
          type="button"
          className="diagram-browser-cancel"
          onClick={() => setConfirming(false)}
        >
          Cancel
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      className="breadcrumb-delete"
      aria-label={`Delete ${name}`}
      title="Delete diagram"
      onClick={() => setConfirming(true)}
    >
      <TrashIcon />
    </button>
  );
}

/**
 * Path of the active diagram in the working directory, as a breadcrumb
 *
 * Clicking a segment opens the contents of its directory, where any diagram can be opened, also
 * one that isn't open in a tab, or deleted. Double clicking the working directory edits its path.
 * When a diagram is active, a button after the path deletes it after a confirmation.
 *
 * @param {Object} props
 * @param {() => void} props.onEditPath Called when the user wants to edit the working directory's path
 * @returns {JSX.Element}
 */
export function Breadcrumb({ onEditPath }) {
  const projectPath = useDiagramStore((state) => state.projectPath);
  const activeTab = useDiagramStore((state) => state.activeTab);
  const tabs = useDiagramStore((state) => state.tabs);
  const paths = useDiagramStore(
    useShallow((state) => Object.keys(state.diagrams)),
  );
  const reviewPaths = useDiagramStore(
    useShallow((state) =>
      Object.keys(state.diagrams).filter((path) => state.diagrams[path].review),
    ),
  );
  const openDiagram = useDiagramStore((state) => state.openDiagram);
  // Segment whose directory is shown (if any).
  const [browsing, setBrowsing] = useState(null);
  const close = useCallback(() => setBrowsing(null), []);

  const segments = breadcrumbSegments(projectPath, activeTab);

  return (
    <nav className="breadcrumb" aria-label="Diagram path">
      {segments.map((segment, i) => (
        <span key={i} className="breadcrumb-item">
          {i > 0 && (
            <span className="breadcrumb-separator" aria-hidden="true">
              ›
            </span>
          )}
          <span className="breadcrumb-anchor">
            <button
              type="button"
              className={
                segment.isDiagram
                  ? "breadcrumb-segment is-diagram"
                  : "breadcrumb-segment"
              }
              title={i === 0 ? projectPath : undefined}
              aria-expanded={browsing === i}
              onClick={() => setBrowsing(browsing === i ? null : i)}
              onDoubleClick={i === 0 ? onEditPath : undefined}
            >
              {segment.label}
            </button>
            {browsing === i && (
              <DiagramBrowser
                directory={segment.directory}
                paths={paths}
                openPaths={tabs}
                reviewPaths={reviewPaths}
                activePath={activeTab}
                onOpen={(path) => {
                  openDiagram(path);
                  close();
                }}
                onDelete={deleteDiagram}
                onClose={close}
              />
            )}
          </span>
        </span>
      ))}
      {activeTab && <DeleteDiagramButton key={activeTab} path={activeTab} />}
    </nav>
  );
}
