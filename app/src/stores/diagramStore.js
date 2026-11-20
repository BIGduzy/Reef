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

/**
 * Directory of a diagram path, relative to the working directory
 *
 * @param {string} path Path of the diagram, such as flows/editSource.mmd
 * @returns {string} Directory of the diagram, or an empty string for the working directory itself
 */
export function directoryOf(path) {
  return path.slice(0, Math.max(path.lastIndexOf("/"), 0));
}

/**
 * File name of a diagram path, without its directory
 *
 * @param {string} path Path of the diagram, such as flows/editSource.mmd
 * @returns {string}
 */
export function fileNameOf(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * Diagram that is open in a tab but not parsed yet
 *
 * @param {Object} fields Fields to set on the diagram
 * @returns {Object}
 */
function unparsedDiagram(fields) {
  return {
    type: null,
    isSyncedWithDisk: true,
    isSourcePending: false,
    status: "loading",
    source: undefined,
    graph: null,
    positioned: null,
    error: null,
    ...fields,
  };
}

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
  projectPath: "",
  // Whether the working directory is still being read, is open or couldn't be read.
  projectStatus: "opening",
  // Why the working directory couldn't be read (if any).
  projectError: null,
  isEditingPath: false,
  // Directories with diagrams, relative to the working directory. The working directory itself is
  // an empty string.
  directories: [],
  activeDirectory: "",
  // Tabs are diagram paths relative to the working directory.
  tabs: [],
  activeTab: null,
  diagrams: {},
  // Tab whose name is being edited (if any).
  editingTab: null,

  // Opens the diagrams of the working directory in tabs, unparsed, and shows the first directory.
  setProject: (path, diagramPaths) =>
    set(() => {
      const directories = [...new Set(diagramPaths.map(directoryOf))];
      const activeDirectory = directories[0] ?? "";
      return {
        projectPath: path,
        projectStatus: "open",
        projectError: null,
        directories,
        activeDirectory,
        tabs: diagramPaths,
        activeTab:
          diagramPaths.find((tab) => directoryOf(tab) === activeDirectory) ??
          null,
        diagrams: Object.fromEntries(
          diagramPaths.map((tab) => [tab, unparsedDiagram()]),
        ),
      };
    }),

  // Records that the working directory couldn't be read.
  setProjectError: (message) =>
    set({ projectStatus: "failed", projectError: message }),

  // Shows the tabs of a directory and makes its first tab the active one.
  setActiveDirectory: (directory) =>
    set((state) => ({
      activeDirectory: directory,
      activeTab:
        state.tabs.find((tab) => directoryOf(tab) === directory) ?? null,
    })),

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

  // Closes a tab. Closing the active tab makes the first remaining tab of the directory active.
  closeTab: (name) =>
    set((state) => {
      const tabs = state.tabs.filter((t) => t !== name);
      const firstInDirectory =
        tabs.find((tab) => directoryOf(tab) === state.activeDirectory) ?? null;
      const activeTab =
        state.activeTab === name ? firstInDirectory : state.activeTab;
      return { tabs, activeTab };
    }),

  // Adds an untitled flowchart in a new active tab in the active directory, starts renaming it and
  // returns the tab name. The new diagram has its source but no graph until the source is applied.
  // It isn't on disk, so it isn't synced with disk.
  newDiagram: () => {
    const fileName = `untitled-${nextNewDiagramId++}${DIAGRAM_EXT}`;
    let name;
    set((state) => {
      name = state.activeDirectory
        ? `${state.activeDirectory}/${fileName}`
        : fileName;
      return {
        tabs: [...state.tabs, name],
        activeTab: name,
        editingTab: name,
        diagrams: {
          ...state.diagrams,
          [name]: unparsedDiagram({
            type: "Flowchart",
            isSyncedWithDisk: false,
            source: NEW_DIAGRAM_SOURCE,
          }),
        },
      };
    });
    return name;
  },

  // Starts renaming a tab.
  startRename: (name) => set({ editingTab: name }),

  // Renames a tab and stops renaming. The tab stays in its directory, the diagram file extension is
  // added, and a blank name keeps the old one.
  renameTab: (oldName, rawNewName) =>
    set((state) => {
      const base = stripExt(rawNewName.trim());
      if (!base) return { editingTab: null };
      const directory = directoryOf(oldName);
      const fileName = `${base}${DIAGRAM_EXT}`;
      const newName = directory ? `${directory}/${fileName}` : fileName;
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
