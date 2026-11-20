import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { idle as tabDragIdle, tabDrag } from "../../editing/gestures/tabDrag";
import { applySource } from "../../pipeline/applySource";
import {
  NEW_DIAGRAM_SOURCE,
  directoryOf,
  fileNameOf,
  useDiagramStore,
  stripExt,
} from "../../stores/diagramStore";

// Transparent image used as the drag image, so the browser doesn't show a copy of the tab while
// the user drags it.
const TRANSPARENT_DRAG_IMAGE =
  typeof Image !== "undefined" ? new Image() : null;
if (TRANSPARENT_DRAG_IMAGE) {
  TRANSPARENT_DRAG_IMAGE.src =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7";
}

/**
 * Bar with a tab for each open diagram in the active directory and a button to add a diagram
 *
 * Clicking a tab opens it, double clicking its name renames it and dragging it reorders the tabs.
 * A dot marks tabs with uncommitted source edits.
 *
 * @returns {JSX.Element}
 */
export function TabBar() {
  const tabs = useDiagramStore(
    useShallow((state) =>
      state.tabs.filter((tab) => directoryOf(tab) === state.activeDirectory),
    ),
  );
  const activeTab = useDiagramStore((state) => state.activeTab);
  const pendingTabs = useDiagramStore(
    useShallow((state) =>
      state.tabs.filter((tab) => state.diagrams[tab]?.isSourcePending),
    ),
  );
  const editingTab = useDiagramStore((state) => state.editingTab);
  const setActiveTab = useDiagramStore((state) => state.setActiveTab);
  const closeTab = useDiagramStore((state) => state.closeTab);
  const newDiagram = useDiagramStore((state) => state.newDiagram);
  const startRename = useDiagramStore((state) => state.startRename);
  const renameTab = useDiagramStore((state) => state.renameTab);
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
                defaultValue={stripExt(fileNameOf(name))}
                autoFocus
                onFocus={(event) => event.target.select()}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.target.blur();
                }}
                onBlur={(event) => renameTab(name, event.target.value)}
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
            {pendingTabs.includes(name) && (
              <span className="tab-dot" title="Unsaved changes"></span>
            )}
            <span className="tab-name" onDoubleClick={() => startRename(name)}>
              {stripExt(fileNameOf(name))}
            </span>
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
        onClick={() => applySource(newDiagram(), NEW_DIAGRAM_SOURCE)}
      >
        +
      </button>
    </nav>
  );
}
