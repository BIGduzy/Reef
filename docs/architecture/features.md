# Features

Which single-step features exist, and which store action and rule do they use?

| Feature | Component | Store action or entry | Rule |
| --- | --- | --- | --- |
| Open a diagram | Breadcrumb | `openDiagram` | Clicking a segment of the active diagram's path lists that directory's subdirectories and diagrams; closed diagrams are muted; picking one opens it in a tab (at the end when it was closed) and activates it |
| Open a tab | TabBar | `setActiveTab` | A pending edit for the tab left is committed first (SourcePanel) |
| Rename or move a diagram | TabBar | `startRename`, then `renameDiagram` | Double-click the tab's name to edit the diagram's path from the working directory, such as `flows/edit-source`; a new directory is created when needed; the file moves too; the old path is kept when empty, unchanged, taken or not valid (taken and not valid show why); `.mmd` added |
| Save a diagram | – | `startDiskSync` | Automatic: a diagram's file is written once its latest text parses; text that doesn't parse is never written; the tab's dot and the status bar show unsaved text |
| Delete a diagram | Breadcrumb, DiagramBrowser | `deleteDiagram` | The delete button after the breadcrumb (for the active diagram) or of a diagram in the breadcrumb's list asks to confirm, then deletes the file, the diagram and its tab; see `use-cases/delete-diagram.mmd` |
| Changes outside Reef | – | `startFileWatch` | Automatic: a diagram file changed outside Reef is applied (text that doesn't parse keeps the last good diagram), a new file is loaded without a tab, a deleted file's diagram and tab are removed; Reef's own writes are ignored; see `use-cases/change-outside-reef.mmd` |
| Close tab | TabBar | `closeTab` | Data kept, so the diagram can be opened again; the tab next to it is activated if it was active; none left shows "No diagram open" |
| Reorder tabs | TabBar | `setActiveTab`, `reorderTabs` | Dragged tab becomes active (`gestures/tab-drag.mmd`) |
| Edit project path | AppBar, Breadcrumb | `startEditPath`, `setProjectPath` | Double-click the working directory in the breadcrumb; trimmed; old path kept if empty |
| Toggle source panel | SourcePanel | `cycleSourcePanelMode` | closed → fixed (340 px) → fit (longest line) → closed |
| Change diagram type | StatusBar | `applySource` with the picked type | The latest text is laid out as that type, source unchanged; text that isn't that type shows a layout error; the next parse sets the type back. Flowchart and Sequence enabled |
| Change layout engine | StatusBar | `setLayoutEngine`, then `applyAllSources` | Only Dagre is enabled; see `use-cases/change-layout-engine.mmd` |
| Fit view | GraphView, ZoomPane | – | Fits the whole diagram; zooms out to 0.1 |
| Dismiss an error | App | – | Uncaught errors show a banner with × |

Code: `app/src/components/ui/TabBar.jsx`, `AppBar.jsx`, `SourcePanel.jsx`, `StatusBar.jsx`;
`app/src/stores/diagramStore.js`, `app/src/stores/configStore.js`.
