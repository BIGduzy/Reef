import { useEffect, useRef, useState } from "react";
import { DIAGRAM_EXT, stripExt } from "../../stores/diagramStore";
import { TrashIcon } from "./icons";
import { ReviewMarker } from "./ReviewMarker";

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * Subdirectories and diagrams directly in a directory
 *
 * @param {string[]} paths Paths of every diagram, relative to the working directory
 * @param {string} directory Directory to list, empty for the working directory itself
 * @returns {{directories: string[], diagrams: string[]}} Paths of the subdirectories and diagrams, each sorted by name
 */
function directoryEntries(paths, directory) {
  const prefix = directory ? `${directory}/` : "";
  const directories = new Set();
  const diagrams = [];
  for (const path of paths) {
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash === -1) diagrams.push(path);
    else directories.add(prefix + rest.slice(0, slash));
  }
  return {
    directories: [...directories].sort(byName),
    diagrams: diagrams.sort(byName),
  };
}

/**
 * Last part of a path
 *
 * @param {string} path Path to take the last part of
 * @returns {string}
 */
const lastPart = (path) => path.slice(path.lastIndexOf("/") + 1);

/**
 * Row for one diagram, which opens it and, when deleting is offered, deletes it after a confirmation
 *
 * @param {Object} props
 * @param {string} props.path Path of the diagram
 * @param {boolean} props.isOpen Whether the diagram is open in a tab
 * @param {boolean} props.isActive Whether the diagram is the active one
 * @param {(path: string) => void} props.onOpen Called with the path when the user picks the diagram
 * @param {(path: string) => void} [props.onDelete] Called with the path when the user confirms deleting the diagram (if any)
 * @returns {JSX.Element}
 */
function DiagramRow({
  path,
  isOpen,
  isActive,
  isUnderReview,
  onOpen,
  onDelete,
}) {
  const [isConfirming, setConfirming] = useState(false);
  const name = stripExt(lastPart(path));

  if (isConfirming) {
    return (
      <div className="diagram-browser-row is-confirming">
        <span className="diagram-browser-question">Delete {name}?</span>
        <button
          type="button"
          className="diagram-browser-confirm"
          onClick={() => onDelete(path)}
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
      </div>
    );
  }

  return (
    <div className="diagram-browser-row">
      <button
        type="button"
        className={[
          "diagram-browser-item",
          isActive && "is-active",
          !isOpen && "is-closed",
        ]
          .filter(Boolean)
          .join(" ")}
        title={isOpen ? path : `${path} (not open)`}
        onClick={() => onOpen(path)}
      >
        {name}
        {isUnderReview && <ReviewMarker />}
      </button>
      {onDelete && (
        <button
          type="button"
          className="diagram-browser-delete"
          aria-label={`Delete ${name}`}
          title="Delete diagram"
          onClick={() => setConfirming(true)}
        >
          <TrashIcon />
        </button>
      )}
    </div>
  );
}

/**
 * Subdirectories and diagrams of one directory, with subdirectories that open in place
 *
 * @param {Object} props
 * @param {string} props.directory Directory to list
 * @param {string[]} props.paths Paths of every diagram
 * @param {string[]} props.openPaths Paths of the diagrams that are open in a tab
 * @param {string[]} props.reviewPaths Paths of the diagrams with changes to review
 * @param {string} [props.activePath] Path of the active diagram (if any)
 * @param {(path: string) => void} props.onOpen Called with the path of the diagram the user picks
 * @param {(path: string) => void} [props.onDelete] Called with the path of the diagram the user deletes (if any)
 * @returns {JSX.Element}
 */
function DirectoryList({
  directory,
  paths,
  openPaths,
  reviewPaths,
  activePath,
  onOpen,
  onDelete,
}) {
  const [expanded, setExpanded] = useState(() => new Set());
  const { directories, diagrams } = directoryEntries(paths, directory);
  const toggle = (path) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  return (
    <ul className="diagram-browser-list">
      {directories.map((path) => (
        <li key={path}>
          <button
            type="button"
            className="diagram-browser-item diagram-browser-directory"
            aria-expanded={expanded.has(path)}
            onClick={() => toggle(path)}
          >
            <span className="diagram-browser-caret" aria-hidden="true">
              {expanded.has(path) ? "▾" : "▸"}
            </span>
            {lastPart(path)}
            {reviewPaths.some((p) => p.startsWith(`${path}/`)) && (
              <ReviewMarker />
            )}
          </button>
          {expanded.has(path) && (
            <DirectoryList
              directory={path}
              paths={paths}
              openPaths={openPaths}
              reviewPaths={reviewPaths}
              activePath={activePath}
              onOpen={onOpen}
              onDelete={onDelete}
            />
          )}
        </li>
      ))}
      {diagrams.map((path) => (
        <li key={path}>
          <DiagramRow
            path={path}
            isOpen={openPaths.includes(path)}
            isActive={path === activePath}
            isUnderReview={reviewPaths.includes(path)}
            onOpen={onOpen}
            onDelete={onDelete}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Dropdown with the subdirectories and diagrams of a directory
 *
 * Subdirectories open in place. Diagrams that aren't open in a tab are muted, and the active
 * diagram is marked. Diagrams with changes to review, and the directories they are in, get a
 * marker. Picking a diagram opens it. When deleting is offered, each diagram has a
 * delete button that asks for confirmation first. Clicking outside the dropdown and the element
 * it opened from, or pressing Escape, closes it.
 *
 * @param {Object} props
 * @param {string} props.directory Directory to list, empty for the working directory itself
 * @param {string[]} props.paths Paths of every diagram, relative to the working directory
 * @param {string[]} props.openPaths Paths of the diagrams that are open in a tab
 * @param {string[]} [props.reviewPaths] Paths of the diagrams with changes to review
 * @param {string} [props.activePath] Path of the active diagram (if any)
 * @param {(path: string) => void} props.onOpen Called with the path of the diagram the user picks
 * @param {(path: string) => void} [props.onDelete] Called with the path of the diagram the user deletes (if any)
 * @param {() => void} props.onClose Called when the dropdown should close
 * @returns {JSX.Element}
 */
export function DiagramBrowser({
  directory,
  paths,
  openPaths,
  reviewPaths = [],
  activePath,
  onOpen,
  onDelete,
  onClose,
}) {
  const rootRef = useRef(null);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.parentElement?.contains(event.target)) onClose();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const prefix = directory ? `${directory}/` : "";
  const content = paths.some((path) => path.startsWith(prefix)) ? (
    <DirectoryList
      directory={directory}
      paths={paths}
      openPaths={openPaths}
      reviewPaths={reviewPaths}
      activePath={activePath}
      onOpen={onOpen}
      onDelete={onDelete}
    />
  ) : (
    <p className="diagram-browser-empty">No {DIAGRAM_EXT} files</p>
  );

  return (
    <div className="diagram-browser" ref={rootRef}>
      {content}
    </div>
  );
}
