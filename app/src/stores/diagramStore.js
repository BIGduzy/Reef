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
    text: "",
    diskText: null,
    type: null,
    isSourcePending: false,
    status: "loading",
    source: undefined,
    graph: null,
    positioned: null,
    error: null,
    review: null,
    ...fields,
  };
}

// Source of a new diagram. It has one Start node, since new nodes are added by dragging a
// connection out of an existing node.
// A new diagram starts without text, and its diagram type is picked after.
export const NEW_DIAGRAM_SOURCE = "";

/**
 * Whether a diagram's file holds the diagram's latest text
 *
 * Text that is typed but not committed yet isn't in the file.
 *
 * @param {Object} diagram Diagram to check
 * @returns {boolean}
 */
export function isSyncedWithDisk(diagram) {
  return !diagram.isSourcePending && diagram.text === diagram.diskText;
}

/**
 * Whether the incoming side of a diagram's review can be accepted
 *
 * A deleted file can always be accepted. Changed text can be accepted once it has parsed.
 *
 * @param {Object} diagram Diagram with a review
 * @returns {boolean}
 */
export function canAcceptReview(diagram) {
  if (diagram.review?.removed) return true;
  return diagram.review?.incoming?.source !== undefined;
}

/**
 * Path of a diagram from the path the user typed
 *
 * The typed path is relative to the working directory, such as flows/edit-source. Leading and
 * doubled slashes are dropped and the diagram file extension is added when it's missing.
 *
 * @param {string} rawPath Path the user typed
 * @returns {string|null} Path of the diagram, an empty string when nothing was typed, or null when
 * the path has a part that is . or ..
 */
export function typedDiagramPath(rawPath) {
  const parts = stripExt(rawPath.trim()).split("/").filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.some((part) => part === "." || part === "..")) return null;
  return `${parts.join("/")}${DIAGRAM_EXT}`;
}

/**
 * First path of an untitled diagram in a directory that isn't open yet
 *
 * @param {string[]} tabs Open tabs
 * @param {string} directory Directory to add the diagram to
 * @returns {string} Path such as flows/untitled-2.mmd
 */
export function untitledPath(tabs, directory) {
  for (let n = 1; ; n++) {
    const fileName = `untitled-${n}${DIAGRAM_EXT}`;
    const path = directory ? `${directory}/${fileName}` : fileName;
    if (!tabs.includes(path)) return path;
  }
}

/**
 * Tabs without one tab, and the tab that is active after it's gone
 *
 * When the tab was the active one, the tab next to it becomes active.
 *
 * @param {Object} state State of the diagram store
 * @param {string} tab Tab to leave out
 * @returns {{tabs: string[], activeTab: string|null}}
 */
function withoutTab(state, tab) {
  const index = state.tabs.indexOf(tab);
  const tabs = state.tabs.filter((t) => t !== tab);
  if (state.activeTab !== tab) return { tabs, activeTab: state.activeTab };
  return { tabs, activeTab: tabs[index] ?? tabs[index - 1] ?? null };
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
  // Tabs are diagram paths relative to the working directory.
  tabs: [],
  activeTab: null,
  diagrams: {},
  // Tab whose name is being edited (if any).
  editingTab: null,
  // How many layouts are being made outside the browser.
  runningLayouts: 0,

  // Counts a layout that is being made outside the browser.
  startLayout: () =>
    set((state) => ({ runningLayouts: state.runningLayouts + 1 })),

  // Stops counting a layout that is made or failed.
  finishLayout: () =>
    set((state) => ({ runningLayouts: state.runningLayouts - 1 })),

  // Loads the diagram files of the working directory, unparsed, without opening any of them in a
  // tab. Each file is given as { path, source }.
  setProject: (path, files) =>
    set(() => {
      return {
        projectPath: path,
        projectStatus: "open",
        projectError: null,
        tabs: [],
        activeTab: null,
        diagrams: Object.fromEntries(
          files.map((file) => [
            file.path,
            unparsedDiagram({ text: file.source, diskText: file.source }),
          ]),
        ),
      };
    }),

  // Records that the working directory couldn't be read.
  setProjectError: (message) =>
    set({ projectStatus: "failed", projectError: message }),

  // Opens a diagram of the working directory in a tab, at the end when it isn't open yet, and makes
  // it the active one.
  openDiagram: (path) =>
    set((state) =>
      state.diagrams[path]
        ? {
            tabs: state.tabs.includes(path)
              ? state.tabs
              : [...state.tabs, path],
            activeTab: path,
          }
        : {},
    ),

  // Makes a tab the active one.
  setActiveTab: (name) => set({ activeTab: name }),

  // Starts editing the project path.
  startEditPath: () => set({ isEditingPath: true }),

  // Stops editing the project path.
  stopEditPath: () => set({ isEditingPath: false }),

  // Sets the latest text of a diagram, as soon as it arrives. A tab that isn't open is ignored.
  setText: (tabName, text) =>
    set((state) =>
      state.diagrams[tabName]
        ? {
            diagrams: {
              ...state.diagrams,
              [tabName]: { ...state.diagrams[tabName], text },
            },
          }
        : {},
    ),

  // Records the text a diagram's file holds. A tab that isn't open is ignored.
  setDiskText: (tabName, diskText) =>
    set((state) =>
      state.diagrams[tabName]
        ? {
            diagrams: {
              ...state.diagrams,
              [tabName]: { ...state.diagrams[tabName], diskText },
            },
          }
        : {},
    ),

  // Writes the matched set of one pipeline run in one go, with the error (if any) the run keeps
  // showing. The text the matched set came from becomes the latest text.
  commitDiagram: (tabName, { source, type, graph, positioned, error = null }) =>
    set((state) => ({
      diagrams: {
        ...state.diagrams,
        [tabName]: {
          ...state.diagrams[tabName],
          text: source,
          source,
          type,
          graph,
          positioned,
          error,
          status: "ready",
        },
      },
    })),

  // Records the error of a failed pipeline run, or of a file that couldn't be written, and keeps
  // the previous matched set. A diagram that never had a matched set gets the failed status. A tab
  // that isn't open is ignored.
  setDiagramError: (tabName, error) =>
    set((state) => {
      const diagram = state.diagrams[tabName];
      if (!diagram) return {};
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

  // Closes a tab and keeps its diagram, so it can be opened again. Closing the active tab makes the
  // tab next to it the active one.
  closeTab: (name) => set((state) => withoutTab(state, name)),

  // Adds a diagram whose file was just created, in a new active tab, and starts renaming it.
  addDiagram: (name, text) =>
    set((state) => ({
      tabs: [...state.tabs, name],
      activeTab: name,
      editingTab: name,
      diagrams: {
        ...state.diagrams,
        [name]: unparsedDiagram({ text, diskText: text }),
      },
    })),

  // Loads a diagram file that appeared after the project opened, without opening it in a tab. A
  // diagram that is already loaded is kept.
  addDiagramFile: (path, source) =>
    set((state) =>
      state.diagrams[path]
        ? {}
        : {
            diagrams: {
              ...state.diagrams,
              [path]: unparsedDiagram({ text: source, diskText: source }),
            },
          },
    ),

  // Removes a deleted diagram and its tab. Removing the active tab makes the tab next to it the
  // active one.
  removeDiagram: (path) =>
    set((state) => {
      const { [path]: _removed, ...diagrams } = state.diagrams;
      return {
        ...withoutTab(state, path),
        diagrams,
        editingTab: state.editingTab === path ? null : state.editingTab,
      };
    }),

  // Opens a review of a change made outside Reef. The diagram stays as it is, and the changed file
  // becomes the incoming side once it's parsed. A diagram that already has a review keeps it.
  startReview: (path) =>
    set((state) => {
      const diagram = state.diagrams[path];
      if (!diagram || diagram.review) return {};
      return {
        diagrams: {
          ...state.diagrams,
          [path]: {
            ...diagram,
            review: { incoming: null, removed: false, diff: null },
          },
        },
      };
    }),

  // Records the incoming side of a review: the changed file's text, and its matched set or error.
  setReviewIncoming: (path, incoming) =>
    set((state) => {
      const diagram = state.diagrams[path];
      if (!diagram?.review) return {};
      return {
        diagrams: {
          ...state.diagrams,
          [path]: { ...diagram, review: { ...diagram.review, incoming } },
        },
      };
    }),

  // Marks whether the file of a diagram under review was deleted outside Reef.
  setReviewRemoved: (path, removed) =>
    set((state) => {
      const diagram = state.diagrams[path];
      if (!diagram?.review) return {};
      return {
        diagrams: {
          ...state.diagrams,
          [path]: { ...diagram, review: { ...diagram.review, removed } },
        },
      };
    }),

  // Records the differences between the diagram and the incoming side of its review.
  setReviewDiff: (path, diff) =>
    set((state) => {
      const diagram = state.diagrams[path];
      if (!diagram?.review) return {};
      return {
        diagrams: {
          ...state.diagrams,
          [path]: { ...diagram, review: { ...diagram.review, diff } },
        },
      };
    }),

  // Makes the incoming side of a review the diagram, and closes the review.
  acceptIncoming: (path) =>
    set((state) => {
      const diagram = state.diagrams[path];
      const incoming = diagram?.review?.incoming;
      if (!incoming || incoming.source === undefined) return {};
      return {
        diagrams: {
          ...state.diagrams,
          [path]: {
            ...diagram,
            text: incoming.text,
            source: incoming.source,
            type: incoming.type,
            graph: incoming.graph,
            positioned: incoming.positioned,
            error: null,
            status: "ready",
            isSourcePending: false,
            review: null,
          },
        },
      };
    }),

  // Closes a review and keeps the diagram as it is.
  closeReview: (path) =>
    set((state) => {
      const diagram = state.diagrams[path];
      if (!diagram?.review) return {};
      return {
        diagrams: { ...state.diagrams, [path]: { ...diagram, review: null } },
      };
    }),

  // Starts renaming a tab.
  startRename: (name) => set({ editingTab: name }),

  // Stops renaming a tab without renaming it.
  stopRename: () => set({ editingTab: null }),

  // Renames a tab and its diagram, and stops renaming.
  renameTab: (oldName, newName) =>
    set((state) => {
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
