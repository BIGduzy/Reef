# Features

Which single-step features exist, and which store action and rule do they use?

| Feature | Component | Store action or entry | Rule |
| --- | --- | --- | --- |
| Open a diagram | Breadcrumb | `openDiagram` | Clicking a segment of the active diagram's path lists that directory's subdirectories and diagrams; closed diagrams are muted; picking one opens it in a tab (at the end when it was closed) and activates it |
| Open a tab | TabBar | `setActiveTab` | A pending edit for the tab left is committed first (SourcePanel) |
| Rename or move a diagram | TabBar | `startRename`, then `renameDiagram` | Double-click the tab's name to edit the diagram's path from the working directory, such as `flows/edit-source`; a new directory is created when needed; the file moves too; the old path is kept when empty, unchanged, taken or not valid (taken and not valid show why); `.mmd` added |
| Save a diagram | – | `startDiskSync` | Automatic: a diagram's file is written once its latest text parses; text that doesn't parse is never written; the tab's dot and the status bar show unsaved text |
| Delete a diagram | Breadcrumb, DiagramBrowser | `deleteDiagram` | The delete button after the breadcrumb (for the active diagram) or of a diagram in the breadcrumb's list asks to confirm, then deletes the file, the diagram and its tab; see `use-cases/delete-diagram.mmd` |
| Changes outside Reef | – | `startFileWatch` | Automatic: a change to a loaded diagram's file opens a review (see Review changes); a new file is loaded without a review and without a tab; Reef's own writes are ignored; see `use-cases/change-outside-reef.mmd` |
| Review changes | ReviewBar, IncomingChanges, GraphView | `acceptChange`, `acceptReview`, `rejectReview`, `startReviewDiff` | The canvas splits in two with one shared camera. Left: the diagram as it is in Reef, editable. The source panel shows the diff inline, line by line like git diff: the diagram's text stays editable, the lines the change replaces are red, and the changed file's lines are shown green below them, each block with a ✓ ("Remove these lines" for a block that only removes). The left side is drawn on the layout of the right side, so the same node sits in the same place on both. Right: the changes, read-only, on one graph with the diagram: added in green, removed in red, a changed node with its current shape as a dashed red outline and its current label struck through, a changed relation with its current line in red beside it. Each change has a ✓ that takes it into the left side, and each class change has a ✓ in the legend (a restyled class marks only the class, not the nodes that use it), except a relation that comes or goes with one of its nodes: accepting a new node brings its relations to the nodes on the left, and accepting a removed node removes its relations (in the source panel the text is taken as it is, comments included); once the left side matches, the changed file is taken as it is and the review closes. Accept all takes the changed file as it is, or removes a deleted diagram; it's disabled while the changed text doesn't parse. Reject all keeps the left side and writes it to the file. Nothing is written while the review is open. Later outside changes replace the right side. The tab and the breadcrumb's list mark diagrams with changes to review; see `use-cases/review-outside-change.mmd` |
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
