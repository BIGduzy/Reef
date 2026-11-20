# Stores

What does each store hold, and which component reads or writes what?

| Store | Field | Meaning |
| --- | --- | --- |
| `diagramStore` | `tabs`, `activeTab` | Open tabs in order, and the one shown. A tab is a diagram's path relative to the working directory |
| `diagramStore` | `directories`, `activeDirectory` | Directories with diagrams, and the one whose tabs are shown. The working directory itself is an empty string |
| `diagramStore` | `projectStatus`, `projectError` | Whether the working directory is being read, is open or couldn't be read, and why |
| `diagramStore` | `diagrams[tab]` | Matched set `source`, `type`, `graph`, `positioned`, plus `error` |
| `diagramStore` | `diagrams[tab].status` | `loading` until the diagram's first run finishes; then `ready` once it has a matched set, or `failed` while every run has failed |
| `diagramStore` | `diagrams[tab].error` | `{ kind: 'parse' \| 'layout', message, source }`; `source` is the text that failed, so the source panel keeps showing it |
| `diagramStore` | `diagrams[tab].isSourcePending` | Text typed but not yet committed |
| `diagramStore` | `diagrams[tab].isSyncedWithDisk` | Shown in the status bar; a fixed value until files are read from disk |
| `diagramStore` | `editingTab` | Tab whose name is being edited |
| `diagramStore` | `projectPath`, `isEditingPath` | Working directory, and whether its path is being edited |
| `configStore` | `layoutEngine` | Preferred layout engine |
| `configStore` | `sourcePanelMode` | `closed`, `fixed` or `fit` |

| Component | Reads | Writes |
| --- | --- | --- |
| `Editor` | `projectStatus`, `projectError`, `activeTab`, `diagrams[activeTab]` | – |
| `DirectoryBar` | `directories`, `activeDirectory`, `projectPath` | `setActiveDirectory` |
| `TabBar` | tabs of `activeDirectory`, `activeTab`, `editingTab`, pending tabs | `setActiveTab`, `newDiagram`, `startRename`, `renameTab`, `closeTab`, `reorderTabs`; calls `applySource` |
| `SourcePanel` | `activeTab`, the latest source of the active diagram, `sourcePanelMode` | `setSourcePending`, `cycleSourcePanelMode`; calls `applySource` |
| `ErrorBanner` | `diagrams[activeTab].error` | – |
| `StatusBar` | `activeTab`, `diagrams[activeTab]`, `layoutEngine` | `setLayoutEngine`; calls `applyAllSources`, and `applySource` with the picked type |
| `AppBar` | `projectPath`, `isEditingPath` | `startEditPath`, `setProjectPath` |

Only pipeline entry functions call `commitDiagram` (which sets `status` to `ready`) and
`setDiagramError` (which sets `failed` unless the diagram is `ready`). `newDiagram` seeds the new
tab's starting source (a deviation from A4, listed in `.agents/reef-spec.toon` as GD-1).

Code: `app/src/stores/diagramStore.js`, `app/src/stores/configStore.js`.
