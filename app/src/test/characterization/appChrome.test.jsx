// Tests for startup, tabs, the status bar, the app bar, the source panel modes, error banners and
// the read-only view.
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  DagreAdapter,
  MermaidView,
  addDiagram,
  addUnparsedDiagram,
  commitSource,
  loadMermaid,
  readDiagram,
  renderApp,
  restoreStores,
  settle,
  snapshotStores,
  renderEditor,
  useConfigStore,
  useDiagramStore,
  waitForStartup,
} from "../harness";

let app;
const q = (selector) => app.container.querySelector(selector);
const qa = (selector) => [...app.container.querySelectorAll(selector)];
const tabNames = () => qa(".tab-name").map((t) => t.textContent);
const tabButton = (label) =>
  qa(".tab").find((t) => t.querySelector(".tab-name")?.textContent === label);
const statusText = () => q(".statusbar").textContent;

/**
 * Types a value into an input and presses Enter
 *
 * @param {HTMLInputElement} input Input to type into
 * @param {string} value Text to type
 * @returns {void}
 */
function commitInput(input, value) {
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
}
let initialTabs;
let initialActiveTab;
let snapshot;
beforeAll(async () => {
  await waitForStartup();
  initialTabs = useDiagramStore.getState().tabs;
  initialActiveTab = useDiagramStore.getState().activeTab;
  snapshot = snapshotStores();
});
beforeEach(() => {
  restoreStores(snapshot);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("opening the project", () => {
  it("opens every diagram of the project in a tab; the first diagram is active", () => {
    expect(initialTabs).toEqual([
      "sequence.mmd",
      "classes.mmd",
      "pie.mmd",
      "TextBasedEditFlow.mmd",
    ]);
    expect(initialActiveTab).toBe("sequence.mmd");
  });

  it("every diagram is parsed at startup", () => {
    expect(readDiagram("TextBasedEditFlow.mmd")).toMatchObject({
      type: "Flowchart",
      error: null,
    });
    expect(readDiagram("TextBasedEditFlow.mmd").graph.nodes.length).toBe(15);
    expect(readDiagram("classes.mmd").type).toBe("Class");
    expect(readDiagram("classes.mmd").graph.nodes.length).toBe(5);
    expect(readDiagram("pie.mmd")).toMatchObject({ type: "Pie", graph: null });
    expect(readDiagram("sequence.mmd")).toMatchObject({
      type: "Sequence",
      graph: null,
    });
  });

  it("the active Flowchart is drawn in the graph view without animating; path and sync status show", async () => {
    useDiagramStore.setState({ activeTab: "TextBasedEditFlow.mmd" });
    app = renderApp();
    await waitFor(() => expect(qa(".react-flow__node")).toHaveLength(15));
    expect(qa(".graph-node-entering")).toHaveLength(0);
    expect(q(".appbar-path").textContent).toBe("~/project/diagrams");
    expect(statusText()).toContain("Synced with disk");
  });

  it("until its first parse and layout finish, a diagram shows the spinner", async () => {
    addUnparsedDiagram("fresh.mmd", "flowchart TD\n    A --> B\n");
    useDiagramStore.setState({ activeTab: "fresh.mmd" });
    app = renderApp();
    expect(q(".editor-loading")).not.toBe(null);
    expect(q(".react-flow")).toBe(null);
    expect(q(".read-only-view")).toBe(null);
  });
});

describe("tabs", () => {
  it("shows a tab per directory above the diagram tabs, with the directories it is in; the tab bar only shows the active directory's diagrams", () => {
    act(() =>
      useDiagramStore
        .getState()
        .setProject("~/work/docs", [
          "a.mmd",
          "flows/b.mmd",
          "flows/c.mmd",
          "flows/deep/d.mmd",
        ]),
    );
    app = renderApp();
    const directoryTabs = () => qa(".directorybar .tab");
    expect(directoryTabs().map((tab) => tab.textContent)).toEqual([
      "docs",
      "docs/flows",
      "docs/flows/deep",
    ]);
    expect(
      directoryTabs().map(
        (tab) => tab.querySelector(".directory-parent")?.textContent ?? null,
      ),
    ).toEqual([null, "docs/", "docs/flows/"]);
    expect(tabNames()).toEqual(["a"]);

    fireEvent.click(directoryTabs()[1]);
    expect(tabNames()).toEqual(["b", "c"]);
    expect(directoryTabs()[1].className).toContain("is-active");
    expect(useDiagramStore.getState().activeTab).toBe("flows/b.mmd");
  });

  it("+ adds untitled-N, a Flowchart with one Start node, active, with its name selected for renaming", async () => {
    app = renderApp();
    fireEvent.click(q(".tab-new"));
    const first = useDiagramStore.getState().activeTab;
    expect(first).toMatch(/^untitled-\d+\.mmd$/);
    const input = q(".tab-rename-input");
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([
      0,
      input.value.length,
    ]);
    await waitFor(() =>
      expect(readDiagram(first).graph?.nodes).toHaveLength(1),
    );
    expect(readDiagram(first).graph.nodes[0]).toMatchObject({
      id: "Start",
      role: "Start",
    });
    await waitFor(() => expect(qa(".react-flow__node")).toHaveLength(1));

    commitInput(q(".tab-rename-input"), "");
    fireEvent.click(q(".tab-new"));
    const n = Number(first.match(/\d+/)[0]);
    expect(useDiagramStore.getState().activeTab).toBe(`untitled-${n + 1}.mmd`);
  });

  it("renaming commits on Enter; .mmd is added; empty or unchanged keeps the old name", async () => {
    app = renderApp();
    fireEvent.doubleClick(tabButton("pie").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "Pies");
    expect(tabNames()).toContain("Pies");
    expect(useDiagramStore.getState().diagrams["Pies.mmd"]).toBeTruthy();

    fireEvent.doubleClick(tabButton("Pies").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "   ");
    expect(tabNames()).toContain("Pies");

    fireEvent.doubleClick(tabButton("Pies").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "Pies.mmd");
    expect(tabNames()).toContain("Pies");
    expect(q(".tab-rename-input")).toBe(null);
  });

  it("closing keeps the data and activates the first tab; with no tabs the editor says so", async () => {
    useDiagramStore.setState({ activeTab: "pie.mmd" });
    app = renderApp();
    fireEvent.click(tabButton("pie").querySelector(".tab-close"));
    expect(tabNames()).not.toContain("pie");
    expect(useDiagramStore.getState().diagrams["pie.mmd"]).toBeTruthy();
    expect(useDiagramStore.getState().activeTab).toBe(
      useDiagramStore.getState().tabs[0],
    );

    act(() =>
      useDiagramStore.setState({
        tabs: ["sequence.mmd"],
        activeTab: "sequence.mmd",
      }),
    );
    fireEvent.click(tabButton("sequence").querySelector(".tab-close"));
    expect(q(".editor-empty").textContent).toBe("No diagram open");
  });

  it("dragging a tab over another reorders them and activates the dragged tab", async () => {
    app = renderApp();
    fireEvent.dragStart(tabButton("pie"), {
      dataTransfer: { setDragImage() {}, effectAllowed: "" },
    });
    fireEvent.dragEnter(tabButton("sequence"));
    fireEvent.dragEnd(tabButton("pie"));
    expect(tabNames().slice(0, 3)).toEqual(["pie", "sequence", "classes"]);
    expect(useDiagramStore.getState().activeTab).toBe("pie.mmd");
  });
});

describe("status bar and app bar", () => {
  it("only Dagre can be picked as layout engine; picking it keeps the graph view", async () => {
    useDiagramStore.setState({ activeTab: "TextBasedEditFlow.mmd" });
    app = renderApp();
    await waitFor(() => expect(qa(".react-flow__node")).toHaveLength(15));
    const dropdown = qa(".statusbar .dropdown")[0];
    fireEvent.click(dropdown.querySelector(".dropdown-trigger"));
    const options = [...dropdown.querySelectorAll(".dropdown-option")].map(
      (o) => [o.textContent, o.disabled],
    );
    expect(options).toEqual([
      ["Dagre", false],
      ["D2", true],
    ]);
    fireEvent.click([...dropdown.querySelectorAll(".dropdown-option")][0]);
    expect(useConfigStore.getState().layoutEngine).toBe("dagre");
    await settle(50);
    expect(qa(".react-flow__node")).toHaveLength(15);
  });

  it("picking a diagram type sets it without touching the source; the next parse sets it back", async () => {
    await addDiagram("typed.mmd", "flowchart TD\n    A --> B\n");
    useDiagramStore.setState({ activeTab: "typed.mmd" });
    app = renderApp();
    const typeDropdown = qa(".statusbar .dropdown")[1];
    fireEvent.click(typeDropdown.querySelector(".dropdown-trigger"));
    const options = [...typeDropdown.querySelectorAll(".dropdown-option")].map(
      (o) => [o.textContent, o.disabled],
    );
    expect(options).toEqual([
      ["Class", true],
      ["Flowchart", false],
      ["Sequence", false],
      ["State diagram", true],
      ["Swimlane", true],
    ]);
    fireEvent.click(
      [...typeDropdown.querySelectorAll(".dropdown-option")].find(
        (o) => o.textContent === "Sequence",
      ),
    );

    await waitFor(() => expect(readDiagram("typed.mmd").type).toBe("Sequence"));
    expect(readDiagram("typed.mmd").source).toBe("flowchart TD\n    A --> B\n");
    expect(statusText()).toContain("Sequence");
    expect(q(".read-only-badge")?.textContent).toBe("Read-only");

    await commitSource("typed.mmd", "flowchart TD\n    A --> B\n");
    expect(readDiagram("typed.mmd").type).toBe("Flowchart");
  });

  it("picking an editable type for text that is not that type shows a layout error and keeps the view", async () => {
    useDiagramStore.setState({ activeTab: "sequence.mmd" });
    app = renderApp();
    const typeDropdown = qa(".statusbar .dropdown")[1];
    fireEvent.click(typeDropdown.querySelector(".dropdown-trigger"));
    fireEvent.click(
      [...typeDropdown.querySelectorAll(".dropdown-option")].find(
        (o) => o.textContent === "Flowchart",
      ),
    );

    await waitFor(() =>
      expect(q(".editor-error-banner")?.textContent).toBe(
        "Can't lay out: This text isn't a Flowchart diagram",
      ),
    );
    expect(readDiagram("sequence.mmd").type).toBe("Sequence");
    expect(q(".read-only-badge")?.textContent).toBe("Read-only");
  });

  it("the project path is edited by double-click; trimmed; empty keeps the old one", async () => {
    app = renderApp();
    fireEvent.doubleClick(q(".appbar-path"));
    commitInput(q(".appbar-path-input"), "  /work/diagrams  ");
    expect(q(".appbar-path").textContent).toBe("/work/diagrams");
    fireEvent.doubleClick(q(".appbar-path"));
    commitInput(q(".appbar-path-input"), "   ");
    expect(q(".appbar-path").textContent).toBe("/work/diagrams");
  });

  it("the source panel toggle cycles closed → fixed → fit → closed", async () => {
    useConfigStore.setState({ sourcePanelMode: "fixed" });
    app = renderApp();
    const toggle = () => q(".source-panel-toggle");
    const panelClass = () => q(".source-panel").className;
    expect([toggle().title, panelClass()]).toEqual([
      "Fit to size",
      "source-panel",
    ]);
    fireEvent.click(toggle());
    expect([toggle().title, panelClass()]).toEqual([
      "Hide source",
      "source-panel source-panel-fit",
    ]);
    fireEvent.click(toggle());
    expect([toggle().title, panelClass()]).toEqual([
      "Show source",
      "source-panel source-panel-closed",
    ]);
    fireEvent.click(toggle());
    expect([toggle().title, panelClass()]).toEqual([
      "Fit to size",
      "source-panel",
    ]);
  });

  it("an uncaught error shows a dismissable banner", async () => {
    app = renderApp();
    fireEvent(
      window,
      new ErrorEvent("error", {
        message: "Something broke",
        error: new Error("Something broke"),
      }),
    );
    expect(q(".global-error-banner").textContent).toContain("Something broke");
    fireEvent.click(q(".global-error-dismiss"));
    expect(q(".global-error-banner")).toBe(null);
  });

  it("the canvas has a fit-view button and zooms out to 0.1", async () => {
    await addDiagram("fit.mmd", "flowchart TD\n    A --> B\n");
    const view = await renderEditor("fit.mmd");
    const button = view.container.querySelector(".canvas-controls .button");
    expect(button.title).toBe("Center and fit the diagram");
    expect(view.flow().minZoom).toBe(0.1);
  });
});

describe("read-only and failing views", () => {
  it("a type without an editor shows the Read-only badge and the read-only view", async () => {
    useDiagramStore.setState({ activeTab: "sequence.mmd" });
    app = renderApp();
    expect(q(".read-only-badge").textContent).toBe("Read-only");
    expect(q(".react-flow__node")).toBe(null);
  });

  it("spinner first, then the SVG; a failed later render keeps it; a failed first render says why", async () => {
    const mermaid = await loadMermaid();
    let resolveFirst;
    vi.spyOn(mermaid, "render").mockImplementationOnce(
      () => new Promise((resolve) => (resolveFirst = resolve)),
    );
    const view = render(<MermaidView source="pie\n  'a' : 1" />);
    await settle(5);
    expect(view.container.querySelector(".editor-loading")).not.toBe(null);
    await act(async () =>
      resolveFirst({
        svg: '<svg viewBox="0 0 10 10"><text>first</text></svg>',
      }),
    );
    await waitFor(() =>
      expect(view.container.querySelector(".read-only-view")).not.toBe(null),
    );
    expect(
      view.container.querySelector(".read-only-view").textContent,
    ).toContain("first");

    vi.spyOn(mermaid, "render").mockRejectedValueOnce(new Error("bad"));
    view.rerender(<MermaidView source="pie broken" />);
    await settle(20);
    expect(
      view.container.querySelector(".read-only-view").textContent,
    ).toContain("first");

    vi.spyOn(mermaid, "render").mockRejectedValueOnce(new Error("never drew"));
    const fresh = render(<MermaidView source="pie broken" />);
    await waitFor(() =>
      expect(fresh.container.textContent).toContain(
        "Can't preview: never drew",
      ),
    );
  });

  it("a layout failure shows the error and keeps the previous diagram", async () => {
    await addDiagram("broken.mmd", "flowchart TD\n    A --> B\n");
    useDiagramStore.setState({ activeTab: "broken.mmd" });
    app = renderApp();
    await waitFor(() => expect(qa(".react-flow__node")).toHaveLength(2));
    vi.spyOn(DagreAdapter, "layout").mockImplementation(() => {
      throw new Error("layout broke");
    });
    await commitSource("broken.mmd", "flowchart TD\n    A --> C\n");
    await waitFor(() => expect(q(".editor-error-banner")).not.toBe(null));
    expect(q(".editor-error-banner").textContent).toBe(
      "Can't lay out: layout broke",
    );
    expect(qa(".graph-node-label").map((l) => l.textContent)).toEqual([
      "A",
      "B",
    ]);
    expect(readDiagram("broken.mmd").source).toBe(
      "flowchart TD\n    A --> C\n",
    );
  });

  it("a diagram whose first parse fails shows only the error", async () => {
    addUnparsedDiagram("never.mmd", "flowchart TD\n    A -->\n");
    useDiagramStore.setState({ activeTab: "never.mmd" });
    app = renderApp();
    await commitSource("never.mmd", "flowchart TD\n    A -->\n");
    expect(q(".editor-error-banner").textContent).toMatch(/^Can't parse: /);
    expect(q(".editor-loading")).toBe(null);
    expect(q(".react-flow")).toBe(null);
    expect(q(".read-only-view")).toBe(null);
  });
});
