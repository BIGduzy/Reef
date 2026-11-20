# Features

Which single-step features exist, and which store action and rule do they use?

| Feature | Component | Store action or entry | Rule |
| --- | --- | --- | --- |
| Show a directory | DirectoryBar | `setActiveDirectory` | The tab bar shows that directory's diagrams; its first diagram becomes active |
| Open a tab | TabBar | `setActiveTab` | A pending edit for the tab left is committed first (SourcePanel) |
| Rename tab | TabBar | `startRename`, `renameTab` | Double-click the name; old name kept if empty or unchanged; `.mmd` added |
| Close tab | TabBar | `closeTab` | Data kept; first tab of the directory activated if it was active; none left shows "No diagram open" |
| Reorder tabs | TabBar | `setActiveTab`, `reorderTabs` | Dragged tab becomes active (`gestures/tab-drag.mmd`) |
| Edit project path | AppBar | `startEditPath`, `setProjectPath` | Double-click; trimmed; old path kept if empty |
| Toggle source panel | SourcePanel | `cycleSourcePanelMode` | closed → fixed (340 px) → fit (longest line) → closed |
| Change diagram type | StatusBar | `applySource` with the picked type | The latest text is laid out as that type, source unchanged; text that isn't that type shows a layout error; the next parse sets the type back. Flowchart and Sequence enabled |
| Change layout engine | StatusBar | `setLayoutEngine`, then `applyAllSources` | Only Dagre is enabled; see `use-cases/change-layout-engine.mmd` |
| Fit view | GraphView, ZoomPane | – | Fits the whole diagram; zooms out to 0.1 |
| Dismiss an error | App | – | Uncaught errors show a banner with × |

Code: `app/src/components/ui/TabBar.jsx`, `AppBar.jsx`, `SourcePanel.jsx`, `StatusBar.jsx`;
`app/src/stores/diagramStore.js`, `app/src/stores/configStore.js`.
