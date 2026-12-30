// Helpers the app tests use to drive the app and read its state. Tests describe behaviour and only
// reach the app's stores and components through this file.
import { useDiagramStore } from "../stores/diagramStore";
import { useConfigStore } from "../stores/configStore";
import { ReactFlowProvider, useReactFlowStoreApi } from "@xyflow/react";
import { expect, vi } from "vitest";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import App from "../components/App";
import { GraphStrategy } from "../components/editor/GraphStrategy";
import { nextClassName } from "../editing/applyEditToGraph";
import { applySource } from "../pipeline/applySource";
import { startDiskSync } from "../pipeline/diskSync";
import { startFileWatch } from "../pipeline/fileWatch";
import { setLayoutPrograms } from "../pipeline/layoutPrograms";
import { startLayoutSync } from "../pipeline/layoutSync";
import { startReviewDiff } from "../pipeline/review";
import { openProject } from "../pipeline/openProject";
import { setProjectFiles } from "../pipeline/projectFiles";
import { SAMPLE_PROJECT } from "./fixtures/sampleProject";
import { memoryFiles } from "./memoryFiles";
import { applyGraphEdit } from "../pipeline/applyGraphEdit";

export { useDiagramStore, useConfigStore, openProject, memoryFiles };
export { setLayoutPrograms };
export { SAMPLE_PROJECT };

// Modules some tests use directly, to spy on them or to test them on their own.
export { loadMermaid } from "../domain/mermaid";
export { DagreAdapter } from "../domain/layout/DagreAdapter";
export { useLayoutTransition } from "../components/renderer/useLayoutTransition";
export { drawnSizes, drawnRoutes } from "../domain/geometry/drawnGeometry";
export { sampleRoute } from "../domain/geometry/routePath";
export { MermaidView } from "../components/renderer/MermaidView";
export { ConnectionPreview } from "../components/renderer/ConnectionPreview";

/**
 * Clicks an element twice as a double-click
 *
 * The clock stands still between the two clicks, so a slow render after the first one can't push
 * the second past the time a double-click allows.
 *
 * @param {Element|(() => Element)} element Element to click, or a function that finds it for each
 * click when the first click can replace it
 * @param {Object} [init] Event fields of both clicks (if any), such as where they land
 * @returns {void}
 */
export function doubleClick(element, init) {
  const now = performance.now();
  const clock = vi.spyOn(performance, "now").mockReturnValue(now);
  const target = () => (typeof element === "function" ? element() : element);
  try {
    fireEvent.click(target(), init);
    fireEvent.click(target(), init);
  } finally {
    clock.mockRestore();
  }
}

/**
 * Lets effects, promises and real timers run for a while
 *
 * Use it to check that something did not happen. To wait for something to happen, use waitFor.
 *
 * @param {number} [ms] Time to wait in milliseconds, 0 by default
 * @returns {Promise<void>}
 */
export function settle(ms = 0) {
  return act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

/**
 * Reads a tab's diagram the way a user would describe it
 *
 * Gives the source text the user last committed, the diagram type, the parsed graph (if any), the
 * error (if any) and whether typed text is still waiting to be committed.
 *
 * @param {string} tab Tab to read
 * @returns {Object|undefined} Diagram of the tab, or undefined if the tab has no diagram
 */
export function readDiagram(tab) {
  const diagram = useDiagramStore.getState().diagrams[tab];
  if (!diagram) return undefined;
  return {
    source: diagram.text,
    type: diagram.type,
    graph: diagram.graph ?? null,
    error: diagram.error
      ? { kind: diagram.error.kind, message: diagram.error.message }
      : null,
    pending: !!diagram.isSourcePending,
  };
}

/**
 * Commits source text for a tab and waits for it to be parsed
 *
 * Commits the text the way the source panel does once the user stops typing.
 *
 * @param {string} tab Tab to commit the text to
 * @param {string} text Source text to commit
 * @returns {Promise<void>}
 */
export async function commitSource(tab, text) {
  await act(() => applySource(tab, text));
}

/**
 * Adds a tab with a flowchart and waits for it to be parsed
 *
 * A diagram already open under the same tab name (if any) is replaced.
 *
 * @param {string} tab Name of the tab to add
 * @param {string} source Source text of the flowchart
 * @returns {Promise<void>}
 */
export async function addDiagram(tab, source) {
  useDiagramStore.setState((state) => ({
    tabs: state.tabs.includes(tab) ? state.tabs : [...state.tabs, tab],
    diagrams: {
      ...state.diagrams,
      [tab]: {
        type: "Flowchart",
        text: source,
        diskText: source,
        isSourcePending: false,
        status: "loading",
        source,
        graph: null,
        positioned: null,
        error: null,
      },
    },
  }));
  await commitSource(tab, source);
}

/**
 * Adds a tab whose source has not been parsed yet
 *
 * The diagram is in the state it has at startup, before its first parse finishes.
 *
 * @param {string} tab Name of the tab to add
 * @param {string} source Source text of the diagram
 * @param {string} [type] Diagram type, "Flowchart" by default
 * @returns {void}
 */
export function addUnparsedDiagram(tab, source, type = "Flowchart") {
  useDiagramStore.setState((state) => ({
    tabs: [...state.tabs, tab],
    diagrams: {
      ...state.diagrams,
      [tab]: {
        type,
        text: source,
        diskText: source,
        isSourcePending: false,
        status: "loading",
        source,
        graph: null,
        positioned: null,
        error: null,
      },
    },
  }));
}

/**
 * Copies the data in the stores, without their actions
 *
 * Pass the copy to restoreStores to reset the stores between tests.
 *
 * @returns {{diagram: Object, config: Object}} Data of the diagram store and the config store
 */
export function snapshotStores() {
  const pick = (state) =>
    Object.fromEntries(
      Object.entries(state).filter(([, value]) => typeof value !== "function"),
    );
  return {
    diagram: pick(useDiagramStore.getState()),
    config: pick(useConfigStore.getState()),
  };
}

/**
 * Puts back store data copied with snapshotStores
 *
 * @param {{diagram: Object, config: Object}} snapshot Store data to put back
 * @returns {void}
 */
export function restoreStores(snapshot) {
  useDiagramStore.setState(snapshot.diagram);
  useConfigStore.setState(snapshot.config);
}

// Files of the sample project the app tests open.
export const sampleFiles = memoryFiles(SAMPLE_PROJECT);

// Startup only runs once, however often a test waits for it.
let started = false;
// The sample diagrams are opened in tabs once, after startup.
let samplesOpened = false;

/**
 * Runs startup and waits for it to finish
 *
 * Startup opens the sample project from files in memory, parses every diagram, starts writing
 * changed diagrams to those files and starts bringing in changes made to them outside Reef. Then every sample diagram is opened in a tab, with the first one
 * active. It counts as finished once the two
 * sample diagrams that have a graph are parsed.
 *
 * @returns {Promise<void>}
 */
export async function waitForStartup() {
  if (!started) {
    started = true;
    setProjectFiles(sampleFiles);
    openProject();
    startDiskSync();
    startFileWatch();
    startReviewDiff();
    startLayoutSync();
  }
  await waitFor(() => {
    expect(readDiagram("TextBasedEditFlow.mmd")?.graph).toBeTruthy();
    expect(readDiagram("classes.mmd")?.graph).toBeTruthy();
  });
  if (!samplesOpened) {
    samplesOpened = true;
    const { openDiagram, setActiveTab } = useDiagramStore.getState();
    act(() => {
      SAMPLE_PROJECT.files.forEach((file) => openDiagram(file.path));
      setActiveTab(SAMPLE_PROJECT.files[0].path);
    });
  }
}

/**
 * Applies a visual edit to a tab's diagram and waits for it to be committed
 *
 * The edit commands are described in docs/architecture/commands.md. An addClass command without a
 * name gets the next free class name, the same one the legend picks.
 *
 * @param {string} tab Tab to edit
 * @param {Object} command Edit command to apply
 * @returns {Promise<string|undefined>} Name given to an addClass command without a name
 */
export async function applyEdit(tab, command) {
  if (command.kind === "addClass" && !command.name) {
    const name = nextClassName(
      useDiagramStore.getState().diagrams[tab].graph.classDefs,
    );
    await act(() => applyGraphEdit(tab, { ...command, name }));
    return name;
  }
  await act(() => applyGraphEdit(tab, command));
}

/**
 * Renders the editable view of a tab and waits for its nodes to show
 *
 * Renders the view the way the editor does, inside a React Flow provider the test can read. The
 * result has a flow function that returns the state of all React Flow stores together.
 *
 * @param {string} tab Tab to render
 * @returns {Promise<Object>} Testing Library render result with the flow function
 */
export async function renderEditor(tab) {
  let flowStores;
  function FlowStoreProbe() {
    flowStores = useReactFlowStoreApi();
    return null;
  }
  function Tab() {
    const diagram = useDiagramStore((state) => state.diagrams[tab]);
    return <GraphStrategy diagram={diagram} tabName={tab} />;
  }
  const view = render(
    <ReactFlowProvider>
      <Tab />
      <FlowStoreProbe />
    </ReactFlowProvider>,
  );
  await waitFor(() =>
    expect(view.container.querySelector(".react-flow__node")).not.toBe(null),
  );
  await settle(20);
  const flow = () =>
    Object.assign(
      {},
      ...Object.values(flowStores).map((store) => store.getState()),
    );
  return { ...view, flow };
}

/**
 * Renders the whole app
 *
 * @returns {Object} Testing Library render result
 */
export function renderApp() {
  return render(<App />);
}
