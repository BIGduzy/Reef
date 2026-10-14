import { create } from 'zustand'

export const DIAGRAM_EXT = '.mmd'

export function stripExt(name) {
  return name.endsWith(DIAGRAM_EXT) ? name.slice(0, -DIAGRAM_EXT.length) : name
}

// Mocked per-tab diagram data. Stands in for component 02/03's output
// (graph model + positioned model) until parsing/layout are wired up.
const MOCK_DIAGRAMS = {
  'flow.mmd': {
    type: 'Flowchart',
    synced: true,
    dirty: false,
    source: `flowchart TD
    Start --> Validate[Validate input]
    Validate --> Reject
    Validate --> Process
    Process --> Done
`,
    nodes: [
      { id: 'start', label: 'Start', x: 110, y: 20 },
      { id: 'validate', label: 'Validate input', x: 110, y: 160, core: true },
      { id: 'reject', label: 'Reject', x: 30, y: 320 },
      { id: 'process', label: 'Process', x: 330, y: 320 },
      { id: 'done', label: 'Done', x: 550, y: 320 },
    ],
    edges: [
      { from: 'start', to: 'validate', path: 'M210,80 L210,160' },
      { from: 'validate', to: 'reject', path: 'M210,240 L130,320' },
      { from: 'validate', to: 'process', path: 'M210,240 L430,320' },
      { from: 'process', to: 'done', path: 'M430,400 L650,320' },
    ],
  },
  'sequence.mmd': {
    type: 'Sequence',
    synced: true,
    dirty: false,
    source: `sequenceDiagram
    participant Human
    participant Editor
    participant Bridge as Mermaid bridge
`,
    nodes: [
      { id: 'human', label: 'Human', x: 110, y: 20, core: true },
      { id: 'editor', label: 'Editor', x: 330, y: 20 },
      { id: 'bridge', label: 'Mermaid bridge', x: 550, y: 20 },
    ],
    edges: [],
  },
  'classes.mmd': {
    type: 'Class',
    synced: false,
    dirty: false,
    source: `classDiagram
    class EditorRegistry
    class FlowchartStrategy
    class SequenceStrategy
    EditorRegistry --> FlowchartStrategy
    EditorRegistry --> SequenceStrategy
`,
    nodes: [
      { id: 'editor-registry', label: 'EditorRegistry', x: 110, y: 20, core: true },
      { id: 'flow-strategy', label: 'FlowchartStrategy', x: 30, y: 160 },
      { id: 'seq-strategy', label: 'SequenceStrategy', x: 330, y: 160 },
    ],
    edges: [
      { from: 'editor-registry', to: 'flow-strategy', path: 'M210,80 L130,160' },
      { from: 'editor-registry', to: 'seq-strategy', path: 'M210,80 L430,160' },
    ],
  },
}

let nextNewDiagramId = 1

export const useReefStore = create((set) => ({
  projectPath: '~/project/diagrams',
  editingPath: false,
  tabs: Object.keys(MOCK_DIAGRAMS),
  activeTab: 'flow.mmd',
  diagrams: MOCK_DIAGRAMS,
  editingTab: null,
  layoutEngine: 'dagre',

  setActiveTab: (name) => set({ activeTab: name }),

  startEditPath: () => set({ editingPath: true }),

  setProjectPath: (rawPath) =>
    set((state) => {
      const value = rawPath.trim()
      return { editingPath: false, projectPath: value || state.projectPath }
    }),

  setLayoutEngine: (engine) => set({ layoutEngine: engine }),

  setDiagramType: (tabName, type) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: { ...state.diagrams[tabName], type },
      },
    })),

  setSource: (tabName, source) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: { ...state.diagrams[tabName], source },
      },
    })),

  setDiagramDirty: (tabName, dirty) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: { ...state.diagrams[tabName], dirty },
      },
    })),

  closeTab: (name) =>
    set((state) => {
      const tabs = state.tabs.filter((t) => t !== name)
      const activeTab = state.activeTab === name ? (tabs[0] ?? null) : state.activeTab
      return { tabs, activeTab }
    }),

  newDiagram: () =>
    set((state) => {
      const name = `untitled-${nextNewDiagramId++}.mmd`
      return {
        tabs: [...state.tabs, name],
        activeTab: name,
        editingTab: name,
        diagrams: {
          ...state.diagrams,
          [name]: {
            type: 'Flowchart',
            synced: true,
            dirty: false,
            source: 'flowchart TD\n',
            nodes: [],
            edges: [],
          },
        },
      }
    }),

  startRename: (name) => set({ editingTab: name }),

  renameTab: (oldName, rawNewName) =>
    set((state) => {
      const base = stripExt(rawNewName.trim())
      if (!base) return { editingTab: null }
      const newName = `${base}${DIAGRAM_EXT}`
      if (newName === oldName) return { editingTab: null }

      const { [oldName]: diagram, ...restDiagrams } = state.diagrams
      return {
        editingTab: null,
        tabs: state.tabs.map((t) => (t === oldName ? newName : t)),
        activeTab: state.activeTab === oldName ? newName : state.activeTab,
        diagrams: { ...restDiagrams, [newName]: diagram },
      }
    }),
}))
