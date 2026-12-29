import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { idle as tabDragIdle, tabDrag } from "../../editing/gestures/tabDrag";
import { createDiagram } from "../../pipeline/createDiagram";
import { renameDiagram } from "../../pipeline/renameDiagram";
import {
  directoryOf,
  isSyncedWithDisk,
  fileNameOf,
  useDiagramStore,
  stripExt,
} from "../../stores/diagramStore";
import { ReviewMarker } from "./ReviewMarker";

// Transparent image used as the drag image, so the browser doesn't show a copy of the tab while
// the user drags it.
const TRANSPARENT_DRAG_IMAGE =
  typeof Image !== "undefined" ? new Image() : null;
if (TRANSPARENT_DRAG_IMAGE) {
  TRANSPARENT_DRAG_IMAGE.src =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7";
}

/**
 * Selects the file name in an input that holds a diagram's path, without its directory
 *
 * @param {HTMLInputElement} input Input to select in
 * @returns {void}
 */
function selectFileName(input) {
  input.setSelectionRange(input.value.lastIndexOf("/") + 1, input.value.length);
}

/**
 * Bar with a tab for each open diagram and a button to add a diagram
 *
 * Clicking a tab opens it, double clicking its name edits its path and dragging it reorders the tabs.
 * Tabs whose file names are the same also show their directory.
 * A dot marks tabs whose file doesn't hold their latest text yet.
 *
 * @returns {JSX.Element}
 */
export function TabBar() {
  const tabs = useDiagramStore((state) => state.tabs);
  // File names of more than one open tab. Those tabs also show their directory.
  const fileNames = tabs.map(fileNameOf);
  const sharedNames = new Set(
    fileNames.filter((fileName, i) => fileNames.indexOf(fileName) !== i),
  );
  const activeTab = useDiagramStore((state) => state.activeTab);
  const reviewTabs = useDiagramStore(
    useShallow((state) =>
      state.tabs.filter((tab) => state.diagrams[tab]?.review),
    ),
  );
  const unsavedTabs = useDiagramStore(
    useShallow((state) =>
      state.tabs.filter(
        (tab) => state.diagrams[tab] && !isSyncedWithDisk(state.diagrams[tab]),
      ),
    ),
  );
  const editingTab = useDiagramStore((state) => state.editingTab);
  const setActiveTab = useDiagramStore((state) => state.setActiveTab);
  const closeTab = useDiagramStore((state) => state.closeTab);
  const startRename = useDiagramStore((state) => state.startRename);
  const reorderTabs = useDiagramStore((state) => state.reorderTabs);

  // Sends a drag event to the tab drag gesture and runs the effect it returns (if any).
  const [drag, setDrag] = useState(tabDragIdle);
  const sendDrag = (event) => {
    const next = tabDrag(drag, event);
    setDrag(next);
    if (next.effect?.kind === "activate") setActiveTab(next.effect.tab);
    if (next.effect?.kind === "reorder")
      reorderTabs(next.effect.from, next.effect.to);
  };

  return (
    <nav className="tabbar" aria-label="Open diagrams">
      {tabs.map((name) => {
        if (name === editingTab) {
          return (
            <span key={name} className="tab is-active tab-editing">
              <input
                className="tab-rename-input"
                defaultValue={stripExt(name)}
                size={Math.max(stripExt(name).length + 2, 12)}
                aria-label="Path of the diagram"
                autoFocus
                onFocus={(event) => selectFileName(event.target)}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.target.blur();
                }}
                onBlur={(event) => renameDiagram(name, event.target.value)}
              />
            </span>
          );
        }

        const className = ["tab", name === activeTab && "is-active"]
          .filter(Boolean)
          .join(" ");

        return (
          <button
            key={name}
            type="button"
            className={className}
            title={name}
            draggable
            onClick={() => setActiveTab(name)}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              if (TRANSPARENT_DRAG_IMAGE)
                event.dataTransfer.setDragImage(TRANSPARENT_DRAG_IMAGE, 0, 0);
              // The browser fires no click when a drag starts, so starting a drag also activates
              // the tab.
              sendDrag({ type: "dragStart", tab: name });
            }}
            onDragEnd={() => sendDrag({ type: "dragEnd" })}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDragEnter={(event) => {
              event.preventDefault();
              sendDrag({ type: "dragEnter", tab: name });
            }}
          >
            {reviewTabs.includes(name) && <ReviewMarker />}
            {!reviewTabs.includes(name) && unsavedTabs.includes(name) && (
              <span className="tab-dot" title="Unsaved changes"></span>
            )}
            <span className="tab-name" onDoubleClick={() => startRename(name)}>
              {stripExt(fileNameOf(name))}
            </span>
            {sharedNames.has(fileNameOf(name)) && (
              <span className="tab-directory">{directoryOf(name) || "/"}</span>
            )}
            <span
              className="tab-close"
              onClick={(event) => {
                event.stopPropagation();
                closeTab(name);
              }}
            >
              &times;
            </span>
          </button>
        );
      })}
      <button
        className="tab tab-new"
        type="button"
        title="New diagram"
        onClick={() => createDiagram()}
      >
        +
      </button>
    </nav>
  );
}
