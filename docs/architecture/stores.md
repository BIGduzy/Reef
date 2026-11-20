# Stores

What does each store hold, and which component reads or writes what?

| Store | Field | Meaning |
| --- | --- | --- |
| `diagramStore` | `tabs`, `activeTab` | Open tabs in order, and the one shown. A tab is a diagram's path relative to the working directory. No diagram is open after the project loads. A closed tab's diagram stays in `diagrams` |
| `diagramStore` | `projectStatus`, `projectError` | Whether the working directory is being read, is open or couldn't be read, and why |
| `diagramStore` | `diagrams[tab].text`, `diskText` | The latest text, which the source panel shows, and the text the diagram's file holds |
| `diagramStore` | `diagrams[tab]` | Matched set `source`, `type`, `graph`, `positioned`, plus `error` |
| `diagramStore` | `diagrams[tab].status` | `loading` until the diagram's first run finishes; then `ready` once it has a matched set, or `failed` while every run has failed |
| `diagramStore` | `diagrams[tab].error` | `{ kind: 'parse' \| 'layout' \| 'write' \| 'delete', message }`. The text that failed stays in `text` |
| `diagramStore` | `diagrams[tab].isSourcePending` | Text typed but not yet committed |
| `diagramStore` | `editingTab` | Tab whose name is being edited |
| `diagramStore` | `projectPath`, `isEditingPath` | Working directory, and whether its path is being edited |
| `configStore` | `layoutEngine` | Preferred layout engine |
| `configStore` | `sourcePanelMode` | `closed`, `fixed` or `fit` |

| Component | Reads | Writes |
| --- | --- | --- |
| `Editor` | `projectStatus`, `projectError`, `activeTab`, `diagrams[activeTab]` | – |
| `Breadcrumb` | `projectPath`, `activeTab`, `tabs`, every diagram's path | `openDiagram`; calls `deleteDiagram` |
| `TabBar` | `tabs`, `activeTab`, `editingTab`, tabs not synced with disk | `setActiveTab`, `startRename`, `closeTab`, `reorderTabs`; calls `createDiagram` and `renameDiagram` |
| `SourcePanel` | `activeTab`, the latest source of the active diagram, `sourcePanelMode` | `setSourcePending`, `cycleSourcePanelMode`; calls `applySource` |
| `ErrorBanner` | `diagrams[activeTab].error` | – |
| `StatusBar` | `activeTab`, `diagrams[activeTab]`, `layoutEngine` | `setLayoutEngine`; calls `applyAllSources`, and `applySource` with the picked type |
| `AppBar` | `projectPath`, `isEditingPath` | `startEditPath`, `setProjectPath` |

Only pipeline entry functions call `commitDiagram` (which sets `status` to `ready`) and
`setDiagramError` (which sets `failed` unless the diagram is `ready`). Entry functions set `text` as
soon as text arrives. A diagram is synced with disk (`isSyncedWithDisk`) when nothing is typed but
uncommitted and its file holds its latest text. The disk sync writes a diagram's file once its
latest text parsed, and records that in `diskText`.

Code: `app/src/stores/diagramStore.js`, `app/src/stores/configStore.js`.
