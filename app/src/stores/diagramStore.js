import { create } from "zustand";

// File extension of diagram files.
export const DIAGRAM_EXT = ".mmd";

/**
 * Removes the diagram file extension from a name (if any)
 *
 * @param {string} name Name to remove the extension from
 * @returns {string} Name without the extension
 */
export function stripExt(name) {
  return name.endsWith(DIAGRAM_EXT) ? name.slice(0, -DIAGRAM_EXT.length) : name;
}

// Mock diagrams per tab. Only the source is written by hand, and type, graph and positioned are
// replaced once the source is applied.
const MOCK_DIAGRAMS = {
  "sequence.mmd": {
    type: "Sequence",
    isSyncedWithDisk: true,
    isSourcePending: false,
    status: "loading",
    source: `sequenceDiagram
    autonumber
    actor Agent as AI agent
    participant Watcher as File watcher
    participant Bridge as Mermaid bridge
    participant Store as Diagram store
    participant Editor
    participant Renderer

    Agent-)Watcher: writes flow.mmd
    activate Watcher
    Watcher->>Watcher: compare with our last write
    Watcher->>Bridge: changed source
    deactivate Watcher
    activate Bridge
    alt parses cleanly
        Bridge->>Store: type + graph model
        Store-->>Editor: diagram changed
        activate Editor
        Editor->>Editor: lay out graph model
        Editor->>Renderer: graph + positioned model
        deactivate Editor
    else parse error
        Bridge-->>Store: error, keep last good model
        Note over Store,Renderer: view keeps the last good render
    end
    deactivate Bridge
    loop until it passes
        Agent->>Agent: reef validate flow.mmd
    end
`,
    graph: {
      nodes: [
        { id: "Agent", label: "AI agent", core: true },
        { id: "Watcher", label: "File watcher" },
        { id: "Bridge", label: "Mermaid bridge" },
        { id: "Store", label: "Diagram store" },
        { id: "Editor", label: "Editor" },
        { id: "Renderer", label: "Renderer" },
      ],
      edges: [],
    },
    positioned: null,
    error: null,
  },
  "classes.mmd": {
    type: "Class",
    isSyncedWithDisk: false,
    isSourcePending: false,
    status: "loading",
    source: `classDiagram
    class EditorRegistry
    class EditorStrategy
    class FlowchartClassStrategy
    class SequenceStrategy
    class FallbackStrategy
    EditorRegistry o-- EditorStrategy
    EditorStrategy <|.. FlowchartClassStrategy
    EditorStrategy <|.. SequenceStrategy
    EditorStrategy <|.. FallbackStrategy
`,
    graph: null,
    positioned: null,
    error: null,
  },
  "pie.mmd": {
    type: "Pie",
    isSyncedWithDisk: true,
    isSourcePending: false,
    status: "loading",
    source: `pie title Editor strategies in v1
    "Editable" : 2
    "Read-only fallback" : 1
`,
    graph: null,
    positioned: null,
    error: null,
  },
  "TextBasedEditFlow.mmd": {
    type: "Flowchart",
    isSyncedWithDisk: true,
    isSourcePending: false,
    status: "loading",
    source: `flowchart TD
    classDef Bridge fill:#8fb8fb,stroke:#2f6fed,color:#102040
    classDef Editor fill:#7fd6ad,stroke:#1f9d7c,color:#0e3324
    classDef Renderer fill:#f9c877,stroke:#b4790a,color:#402a05
    classDef LayoutEngine fill:#6fd0d9,stroke:#1b8a93,color:#0b3335

    Start([Edit source text]) --> Parse[Diagram bridge parses source]:::Bridge
    Parse --> ParsedOK{Parsed without error?}:::Bridge
    ParsedOK -->|No| KeepLast[Record parse error]:::Bridge
    KeepLast --> ErrorBanner[Show error banner]:::Renderer
    ErrorBanner --> KeepOldView([Keep old view])
    ParsedOK -->|Yes| UpdateStore[Update diagram type, graph model and clear parse error]:::Bridge
    UpdateStore --> GraphShaped{Supported diagram type?}:::Editor
    GraphShaped -->|No| MermaidFallback[Mermaid fallback read-only view]:::Renderer
    MermaidFallback --> UpdateView([Update view])
    GraphShaped -->|Yes| RunLayout[Convert graph to positioned model]:::LayoutEngine
    RunLayout --> LayoutOK{Layout succeeded?}:::Editor
    LayoutOK -->|No| ErrorBanner
    LayoutOK -->|Yes| StrategyRegistered{Edit strategy registered?}:::Editor
    StrategyRegistered -->|Yes| EditableView[Editable view]:::Renderer
    StrategyRegistered -->|No| FallbackGraphView[Read-only view]:::Renderer
    EditableView --> UpdateView
    FallbackGraphView --> UpdateView
`,
    graph: null,
    positioned: null,
    error: null,
  },
};

let nextNewDiagramId = 1;

// Source of a new diagram. It has one Start node, since new nodes are added by dragging a
// connection out of an existing node.
export const NEW_DIAGRAM_SOURCE = "flowchart TD\n    Start([Start])\n";

/**
 * Source text last committed for a diagram, whether or not it parsed
 *
 * @param {Object} [diagram] Diagram to read the source of (if any)
 * @returns {string|undefined} Text of the failed run after the matched set (if any), otherwise the matched set's source
 */
export function latestSource(diagram) {
  return diagram?.error?.source ?? diagram?.source;
}

/**
 * Store for the project path, the open tabs and their diagrams
 */
export const useDiagramStore = create((set) => ({
  projectPath: "~/project/diagrams",
  isEditingPath: false,
  tabs: Object.keys(MOCK_DIAGRAMS),
  activeTab: "TextBasedEditFlow.mmd",
  diagrams: MOCK_DIAGRAMS,
  // Tab whose name is being edited (if any).
  editingTab: null,

  // Makes a tab the active one.
  setActiveTab: (name) => set({ activeTab: name }),

  // Starts editing the project path.
  startEditPath: () => set({ isEditingPath: true }),

  // Sets the project path and stops editing it. A blank path keeps the current one.
  setProjectPath: (rawPath) =>
    set((state) => {
      const value = rawPath.trim();
      return { isEditingPath: false, projectPath: value || state.projectPath };
    }),

  // Writes the matched set of one pipeline run in one go, with the error (if any) the run keeps
  // showing.
  commitDiagram: (tabName, { source, type, graph, positioned, error = null }) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: {
          ...state.diagrams[tabName],
          source,
          type,
          graph,
          positioned,
          error,
          status: "ready",
        },
      },
    })),

  // Records the error of a failed pipeline run and keeps the previous matched set. error.source
  // holds the text that failed. A diagram that never had a matched set gets the failed status.
  setDiagramError: (tabName, error) =>
    set((state) => {
      const diagram = state.diagrams[tabName];
      const status = diagram.status === "ready" ? "ready" : "failed";
      return {
        diagrams: {
          ...state.diagrams,
          [tabName]: { ...diagram, error, status },
        },
      };
    }),

  // Marks whether a tab has source text that isn't committed yet.
  setSourcePending: (tabName, isSourcePending) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: { ...state.diagrams[tabName], isSourcePending },
      },
    })),

  // Moves a tab to the position of another tab.
  reorderTabs: (fromName, toName) =>
    set((state) => {
      if (fromName === toName) return {};
      const tabs = [...state.tabs];
      const fromIndex = tabs.indexOf(fromName);
      const toIndex = tabs.indexOf(toName);
      if (fromIndex === -1 || toIndex === -1) return {};

      tabs.splice(fromIndex, 1);
      tabs.splice(toIndex, 0, fromName);
      return { tabs };
    }),

  // Closes a tab. Closing the active tab makes the first remaining tab active.
  closeTab: (name) =>
    set((state) => {
      const tabs = state.tabs.filter((t) => t !== name);
      const activeTab =
        state.activeTab === name ? (tabs[0] ?? null) : state.activeTab;
      return { tabs, activeTab };
    }),

  // Adds an untitled flowchart in a new active tab, starts renaming it and returns the tab name.
  // The new diagram has its source but no graph until the source is applied.
  newDiagram: () => {
    const name = `untitled-${nextNewDiagramId++}.mmd`;
    set((state) => ({
      tabs: [...state.tabs, name],
      activeTab: name,
      editingTab: name,
      diagrams: {
        ...state.diagrams,
        [name]: {
          type: "Flowchart",
          isSyncedWithDisk: true,
          isSourcePending: false,
          status: "loading",
          source: NEW_DIAGRAM_SOURCE,
          graph: null,
          positioned: null,
          error: null,
        },
      },
    }));
    return name;
  },

  // Starts renaming a tab.
  startRename: (name) => set({ editingTab: name }),

  // Renames a tab and stops renaming. The diagram file extension is added, and a blank name keeps
  // the old one.
  renameTab: (oldName, rawNewName) =>
    set((state) => {
      const base = stripExt(rawNewName.trim());
      if (!base) return { editingTab: null };
      const newName = `${base}${DIAGRAM_EXT}`;
      if (newName === oldName) return { editingTab: null };

      const { [oldName]: diagram, ...restDiagrams } = state.diagrams;
      return {
        editingTab: null,
        tabs: state.tabs.map((t) => (t === oldName ? newName : t)),
        activeTab: state.activeTab === oldName ? newName : state.activeTab,
        diagrams: { ...restDiagrams, [newName]: diagram },
      };
    }),
}));

// In development the store is available as window.__diagramStore, so diagrams can be set up and
// inspected from the browser console. Production builds leave this out.
if (import.meta.env.DEV && typeof window !== "undefined") {
  window.__diagramStore = useDiagramStore;
}
