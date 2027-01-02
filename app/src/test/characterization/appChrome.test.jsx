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
  memoryFiles,
  openProject,
  readDiagram,
  SAMPLE_PROJECT,
  renderApp,
  restoreStores,
  sampleFiles,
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
let snapshot;
beforeAll(async () => {
  await waitForStartup();
  snapshot = snapshotStores();
});
beforeEach(() => {
  restoreStores(snapshot);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("opening the project", () => {
  it("loads every diagram of the project without opening any; the editor says where to open one", async () => {
    await act(() => openProject({ files: memoryFiles(SAMPLE_PROJECT) }));
    expect(useDiagramStore.getState().tabs).toEqual([]);
    expect(useDiagramStore.getState().activeTab).toBe(null);
    expect(Object.keys(useDiagramStore.getState().diagrams)).toEqual([
      "sequence.mmd",
      "classes.mmd",
      "pie.mmd",
      "TextBasedEditFlow.mmd",
    ]);
    app = renderApp();
    expect(q(".editor-empty").textContent).toBe("No diagram open");
    expect(q(".editor-hint").textContent).toBe(
      "Open one from the path at the top",
    );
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
    expect(q(".breadcrumb-segment").title).toBe("~/project/diagrams");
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
  it("shows the path of the active diagram as a breadcrumb; the tab bar shows every open diagram", () => {
    act(() =>
      useDiagramStore.getState().setProject(
        "~/work/docs",
        ["a.mmd", "flows/b.mmd", "flows/deep/a.mmd"].map((path) => ({
          path,
          source: "pie",
        })),
      ),
    );
    act(() =>
      ["a.mmd", "flows/b.mmd", "flows/deep/a.mmd"].forEach((path) =>
        useDiagramStore.getState().openDiagram(path),
      ),
    );
    act(() => useDiagramStore.getState().setActiveTab("flows/deep/a.mmd"));
    app = renderApp();
    const segments = () =>
      qa(".breadcrumb-segment").map((segment) => segment.textContent);
    expect(segments()).toEqual(["docs", "flows", "deep", "a"]);
    expect(tabNames()).toEqual(["a", "b", "a"]);
    expect(qa(".tab-directory").map((d) => d.textContent)).toEqual([
      "/",
      "flows/deep",
    ]);
  });

  it("editing a tab's path moves the diagram and its file to another directory", async () => {
    sampleFiles.contents.set("notes/move-me.mmd", "flowchart TD\n    A\n");
    await addDiagram("notes/move-me.mmd", "flowchart TD\n    A\n");
    app = renderApp();
    fireEvent.doubleClick(tabButton("move-me").querySelector(".tab-name"));
    expect(q(".tab-rename-input").value).toBe("notes/move-me");
    commitInput(q(".tab-rename-input"), "archive/moved");
    await waitFor(() => expect(tabNames()).toContain("moved"));
    expect(tabButton("moved").title).toBe("archive/moved.mmd");
    expect(sampleFiles.contents.has("archive/moved.mmd")).toBe(true);
    expect(sampleFiles.contents.has("notes/move-me.mmd")).toBe(false);
  });

  it("the delete button after the breadcrumb deletes the active diagram after a confirmation", async () => {
    sampleFiles.contents.set("active-doomed.mmd", "flowchart TD\n    A\n");
    await addDiagram("active-doomed.mmd", "flowchart TD\n    A\n");
    act(() => useDiagramStore.getState().setActiveTab("active-doomed.mmd"));
    app = renderApp();
    fireEvent.click(q(".breadcrumb-delete"));
    expect(q(".breadcrumb-confirm").textContent).toContain(
      "Delete active-doomed?",
    );
    fireEvent.click(q(".breadcrumb-confirm .diagram-browser-cancel"));
    expect(q(".breadcrumb-confirm")).toBe(null);

    fireEvent.click(q(".breadcrumb-delete"));
    fireEvent.click(q(".breadcrumb-confirm .diagram-browser-confirm"));
    await waitFor(() => expect(tabNames()).not.toContain("active-doomed"));
    expect(sampleFiles.contents.has("active-doomed.mmd")).toBe(false);
  });

  it("there is no delete button after the breadcrumb when no diagram is open", () => {
    act(() => useDiagramStore.setState({ tabs: [], activeTab: null }));
    app = renderApp();
    expect(q(".breadcrumb-delete")).toBe(null);
  });

  it("a diagram in the breadcrumb's list is deleted after a confirmation, with its file and tab", async () => {
    sampleFiles.contents.set("doomed.mmd", "flowchart TD\n    A\n");
    await addDiagram("doomed.mmd", "flowchart TD\n    A\n");
    app = renderApp();
    fireEvent.click(qa(".breadcrumb-segment")[0]);
    const row = () =>
      qa(".diagram-browser-row").find((r) => r.textContent.includes("doomed"));
    fireEvent.click(row().querySelector(".diagram-browser-delete"));
    expect(row().textContent).toContain("Delete doomed?");

    fireEvent.click(row().querySelector(".diagram-browser-cancel"));
    expect(row().querySelector(".diagram-browser-delete")).not.toBe(null);

    fireEvent.click(row().querySelector(".diagram-browser-delete"));
    fireEvent.click(row().querySelector(".diagram-browser-confirm"));
    await waitFor(() => expect(tabNames()).not.toContain("doomed"));
    expect(sampleFiles.contents.has("doomed.mmd")).toBe(false);
    expect(useDiagramStore.getState().diagrams["doomed.mmd"]).toBeUndefined();
    expect(row()).toBeUndefined();
  });

  it("a breadcrumb segment lists its directory, where a closed diagram can be opened again", () => {
    act(() =>
      useDiagramStore.getState().setProject(
        "~/work/docs",
        ["a.mmd", "flows/b.mmd", "flows/deep/c.mmd"].map((path) => ({
          path,
          source: "pie",
        })),
      ),
    );
    act(() =>
      ["a.mmd", "flows/b.mmd", "flows/deep/c.mmd"].forEach((path) =>
        useDiagramStore.getState().openDiagram(path),
      ),
    );
    act(() => useDiagramStore.getState().closeTab("flows/b.mmd"));
    app = renderApp();
    expect(tabNames()).toEqual(["a", "c"]);

    fireEvent.click(qa(".breadcrumb-segment")[0]);
    const items = () =>
      qa(".diagram-browser-item").map((item) => item.textContent);
    expect(items()).toEqual(["▸flows", "a"]);
    fireEvent.click(q(".diagram-browser-directory"));
    expect(items()).toEqual(["▾flows", "▸deep", "b", "a"]);
    const closed = qa(".diagram-browser-item").find(
      (item) => item.textContent === "b",
    );
    expect(closed.className).toContain("is-closed");

    fireEvent.click(closed);
    expect(q(".diagram-browser")).toBe(null);
    expect(tabNames()).toEqual(["a", "c", "b"]);
    expect(useDiagramStore.getState().activeTab).toBe("flows/b.mmd");
    expect(qa(".breadcrumb-segment").map((s) => s.textContent)).toEqual([
      "docs",
      "flows",
      "b",
    ]);
  });

  it("+ adds untitled-N, an empty diagram showing the diagram selector, active, with its name selected for renaming", async () => {
    app = renderApp();
    fireEvent.click(q(".tab-new"));
    await waitFor(() =>
      expect(useDiagramStore.getState().activeTab).toMatch(
        /^untitled-\d+\.mmd$/,
      ),
    );
    const first = useDiagramStore.getState().activeTab;
    const input = q(".tab-rename-input");
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([
      0,
      input.value.length,
    ]);
    expect(readDiagram(first).source).toBe("");
    await waitFor(() => expect(q(".diagram-selector")).not.toBe(null));
    expect(
      qa(".diagram-selector-type").map(
        (b) => b.querySelector(".diagram-selector-name").textContent,
      ),
    ).toEqual(["Flowchart", "Class", "Mindmap", "State diagram", "C4"]);

    commitInput(q(".tab-rename-input"), "");
    fireEvent.click(q(".tab-new"));
    const n = Number(first.match(/\d+/)[0]);
    await waitFor(() =>
      expect(useDiagramStore.getState().activeTab).toBe(
        `untitled-${n + 1}.mmd`,
      ),
    );
  });

  it("+ next to a diagram in a directory selects only the new diagram's name, not its directory", async () => {
    await addDiagram("flows/next.mmd", "flowchart TD\n    A\n");
    useDiagramStore.setState({ activeTab: "flows/next.mmd" });
    app = renderApp();
    fireEvent.click(q(".tab-new"));
    await waitFor(() =>
      expect(useDiagramStore.getState().activeTab).toMatch(
        /^flows\/untitled-\d+\.mmd$/,
      ),
    );
    const input = q(".tab-rename-input");
    expect(document.activeElement).toBe(input);
    expect(input.value.slice(input.selectionStart, input.selectionEnd)).toMatch(
      /^untitled-\d+$/,
    );
    expect(input.selectionEnd).toBe(input.value.length);
  });

  it("picking a diagram type in the selector starts the diagram with that type's starter text", async () => {
    await addDiagram("blank.mmd", "");
    useDiagramStore.setState({ activeTab: "blank.mmd" });
    app = renderApp();
    await waitFor(() => expect(q(".diagram-selector")).not.toBe(null));
    fireEvent.click(
      qa(".diagram-selector-type").find((b) => b.textContent.includes("Class")),
    );
    await waitFor(() => expect(readDiagram("blank.mmd").type).toBe("Class"));
    expect(readDiagram("blank.mmd").source).toBe(
      "classDiagram\n    class NewClass\n",
    );
    await waitFor(() => expect(q(".diagram-selector")).toBe(null));
    expect(q(".graph-node-class")).not.toBe(null);
  });

  it("the selector stays while typed text doesn't parse, with the error above it, and picking replaces the text", async () => {
    await addDiagram("typing.mmd", "");
    useDiagramStore.setState({ activeTab: "typing.mmd" });
    app = renderApp();
    await waitFor(() => expect(q(".diagram-selector")).not.toBe(null));
    await commitSource("typing.mmd", "flow");
    await waitFor(() => expect(q(".editor-error-banner")).not.toBe(null));
    expect(q(".diagram-selector")).not.toBe(null);
    expect(q(".read-only-badge")).toBe(null);
    fireEvent.click(
      qa(".diagram-selector-type").find((b) =>
        b.textContent.includes("Flowchart"),
      ),
    );
    await waitFor(() =>
      expect(readDiagram("typing.mmd").type).toBe("Flowchart"),
    );
    expect(readDiagram("typing.mmd").source).toBe(
      "flowchart TD\n    Start([Start])\n",
    );
  });

  it("renaming commits on Enter; .mmd is added; empty or unchanged keeps the old name", async () => {
    app = renderApp();
    fireEvent.doubleClick(tabButton("pie").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "Pies");
    await waitFor(() => expect(tabNames()).toContain("Pies"));
    expect(useDiagramStore.getState().diagrams["Pies.mmd"]).toBeTruthy();

    fireEvent.doubleClick(tabButton("Pies").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "   ");
    expect(tabNames()).toContain("Pies");

    fireEvent.doubleClick(tabButton("Pies").querySelector(".tab-name"));
    commitInput(q(".tab-rename-input"), "Pies.mmd");
    expect(tabNames()).toContain("Pies");
    expect(q(".tab-rename-input")).toBe(null);
  });

  it("closing keeps the data and activates the tab next to it; with no tabs the editor says so", async () => {
    useDiagramStore.setState({ activeTab: "pie.mmd" });
    app = renderApp();
    const next = tabNames()[tabNames().indexOf("pie") + 1];
    fireEvent.click(tabButton("pie").querySelector(".tab-close"));
    expect(tabNames()).not.toContain("pie");
    expect(useDiagramStore.getState().diagrams["pie.mmd"]).toBeTruthy();
    expect(useDiagramStore.getState().activeTab).toBe(`${next}.mmd`);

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
  it("without TALA only Dagre can be picked as layout engine; picking it keeps the graph view", async () => {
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
      ["TALA", true],
    ]);
    fireEvent.click([...dropdown.querySelectorAll(".dropdown-option")][0]);
    expect(useConfigStore.getState().layoutEngines.plain).toBe("dagre");
    await settle(50);
    expect(qa(".react-flow__node")).toHaveLength(15);
  });

  it("a C4 diagram also shows its kind, and picking another one rewrites its header", async () => {
    await addDiagram("c4.mmd", 'C4Context\n    System(a, "A")\n');
    useDiagramStore.setState({ activeTab: "c4.mmd" });
    app = renderApp();
    const kind = qa(".statusbar .dropdown")[2];
    fireEvent.click(kind.querySelector(".dropdown-trigger"));
    const options = [...kind.querySelectorAll(".dropdown-option")];
    expect(options.map((o) => o.textContent)).toEqual([
      "Context",
      "Container",
      "Component",
      "Dynamic",
      "Deployment",
    ]);
    fireEvent.click(options[4]);
    await waitFor(() =>
      expect(readDiagram("c4.mmd").source).toBe(
        'C4Deployment\n    System(a, "A")\n',
      ),
    );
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
      ["C4", false],
      ["Class", false],
      ["Flowchart", false],
      ["Mindmap", false],
      ["Sequence", false],
      ["State diagram", false],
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

  it("picking Class for a new diagram that is still untouched starts a class diagram", async () => {
    await addDiagram("fresh.mmd", "flowchart TD\n    Start([Start])\n");
    useDiagramStore.setState({ activeTab: "fresh.mmd" });
    app = renderApp();
    const typeDropdown = qa(".statusbar .dropdown")[1];
    fireEvent.click(typeDropdown.querySelector(".dropdown-trigger"));
    fireEvent.click(
      [...typeDropdown.querySelectorAll(".dropdown-option")].find(
        (o) => o.textContent === "Class",
      ),
    );
    await waitFor(() => expect(readDiagram("fresh.mmd").type).toBe("Class"));
    expect(readDiagram("fresh.mmd").source).toBe(
      "classDiagram\n    class NewClass\n",
    );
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

  it("the project path is edited by double-click; a folder that can't be opened shows why; Escape and an empty path keep the folder", async () => {
    app = renderApp();
    const path = q(".breadcrumb-segment").title;
    fireEvent.doubleClick(q(".breadcrumb-segment"));
    fireEvent.change(q(".appbar-path-input"), {
      target: { value: "  /nowhere  " },
    });
    fireEvent.blur(q(".appbar-path-input"));
    await waitFor(() =>
      expect(q(".appbar-path-error")?.textContent).toBe(
        "/nowhere isn't a folder",
      ),
    );
    fireEvent.keyDown(q(".appbar-path-input"), { key: "Escape" });
    expect(q(".appbar-path-input")).toBeNull();
    expect(q(".breadcrumb-segment").title).toBe(path);
    fireEvent.doubleClick(q(".breadcrumb-segment"));
    fireEvent.change(q(".appbar-path-input"), { target: { value: "   " } });
    fireEvent.blur(q(".appbar-path-input"));
    await waitFor(() => expect(q(".appbar-path-input")).toBeNull());
    expect(q(".breadcrumb-segment").title).toBe(path);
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

  it("the browser's ResizeObserver loop warning shows no banner", async () => {
    app = renderApp();
    fireEvent(
      window,
      new ErrorEvent("error", {
        message:
          "ResizeObserver loop completed with undelivered notifications.",
      }),
    );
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

describe("reviewing changes made outside Reef", () => {
  const tab = "TextBasedEditFlow.mmd";

  it("a changed file shows the diagram on the left and the changes on the right; one change can be accepted, then all", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const incoming = `${before}    Extra[Extra]\n    Other[Other]\n`;
    act(() =>
      sampleFiles.changeOutside({
        kind: "changed",
        path: tab,
        source: incoming,
      }),
    );
    await waitFor(() => expect(q(".review-bar")).not.toBe(null));
    expect(q(".review-bar-title").textContent).toBe("Changed outside Reef");
    expect(statusText()).toContain("Changes to review");
    expect(
      tabButton("TextBasedEditFlow").querySelector(".review-marker"),
    ).not.toBe(null);
    const [diagramPane, changesPane] = qa(".review-pane");
    await waitFor(() =>
      expect(changesPane.querySelectorAll(".diff-added")).toHaveLength(2),
    );
    expect(diagramPane.querySelector(".diff-added")).toBe(null);
    expect(readDiagram(tab).source).toBe(before);

    const extra = [...changesPane.querySelectorAll(".diff-added")].find((n) =>
      n.textContent.includes("Extra"),
    );
    fireEvent.click(extra.querySelector(".diff-accept"));
    await waitFor(() =>
      expect(readDiagram(tab).graph.nodes.map((n) => n.id)).toContain("Extra"),
    );
    await waitFor(() =>
      expect(changesPane.querySelectorAll(".diff-added")).toHaveLength(1),
    );

    fireEvent.click(q(".review-accept"));
    await waitFor(() => expect(q(".review-bar")).toBe(null));
    expect(readDiagram(tab).source).toBe(incoming);
  });

  it("rejects one node with its relation on the canvas and accepts the other", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const source = `${before}    Extra[Extra]\n    Other[Other]\n    UpdateView --> Extra\n`;
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    const added = (id) =>
      q(`.review-pane .diff-added[data-id="${id}"] .diff-reject`);
    await waitFor(() => expect(added("Extra")).not.toBeNull());
    expect(qa(".review-pane .diff-reject")).toHaveLength(2);
    fireEvent.click(added("Extra"));
    await waitFor(() => expect(added("Other")).not.toBeNull());
    expect(added("Extra")).toBeNull();
    expect(q(".source-editor").textContent).not.toContain("Extra[Extra]");
    expect(readDiagram(tab).source).toBe(before);
    expect(sampleFiles.contents.get(tab)).toBe(source);
    fireEvent.click(q(".review-accept"));
    await waitFor(() => expect(sampleFiles.contents.get(tab)).not.toBe(source));
    const result = readDiagram(tab);
    expect(result.source).not.toContain("Extra");
    expect(result.source).toContain("Other[Other]");
    expect(result.graph.edges.some((e) => e.target === "Extra")).toBe(false);
  });

  it("rejects a node rename, an edge label, a subgraph and a style class on the canvas", async () => {
    // React Flow needs both panes mounted before measuring the handles that anchor edges.
    const { observe } = ResizeObserver.prototype;
    vi.spyOn(ResizeObserver.prototype, "observe").mockImplementation(
      function (target) {
        queueMicrotask(() => observe.call(this, target));
      },
    );
    act(() => useDiagramStore.getState().setActiveTab(tab));
    const before =
      "flowchart TD\n    classDef hot fill:#ff0000\n    subgraph box [Group]\n        A[Draft]:::hot\n        B[Review]\n    end\n    A -->|next| B\n";
    await commitSource(tab, before);
    app = renderApp();
    const source = before
      .replace("Draft", "Write")
      .replace("next", "skip")
      .replace("Group", "Process")
      .replace("#ff0000", "#00ff00");
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    for (const selector of [
      '[data-id="A"]',
      ".relation-edge-label",
      ".subgraph-title",
      ".legend-row",
    ]) {
      const button = () => q(`.review-pane ${selector} .diff-reject`);
      await waitFor(() => expect(button(), selector).not.toBeNull());
      fireEvent.click(button());
    }
    await waitFor(() => expect(q(".review-bar")).toBeNull());
    expect(readDiagram(tab).source).toBe(before);
    await waitFor(() => expect(sampleFiles.contents.get(tab)).toBe(before));
  });

  it("the source panel shows the changed file's lines inline; a change taken there goes into the source", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    act(() =>
      sampleFiles.changeOutside({
        kind: "changed",
        path: tab,
        source: `${before}    Extra[Extra]\n`,
      }),
    );
    await waitFor(() =>
      expect(q(".source-editor .cm-diff-incoming")?.textContent).toContain(
        "Extra[Extra]",
      ),
    );
    expect(readDiagram(tab).source).toBe(before);
    fireEvent.click(q(".source-editor .source-diff-accept"));
    await waitFor(() => expect(q(".review-bar")).toBe(null));
    expect(readDiagram(tab).source).toBe(`${before}    Extra[Extra]\n`);
  });

  it("rejects one of several added lines and accepts the rest without writing early", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const source = `${before}    First[First]\n    Second[Second]\n    Third[Third]\n`;
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    await waitFor(() => expect(qa(".source-diff-reject")).toHaveLength(3));
    fireEvent.click(qa(".source-diff-reject")[1]);
    await waitFor(() => expect(qa(".review-pane .diff-added")).toHaveLength(2));
    expect(q(".cm-diff-incoming").textContent).not.toContain("Second");
    expect(readDiagram(tab).source).toBe(before);
    expect(sampleFiles.contents.get(tab)).toBe(source);
    fireEvent.click(q(".review-accept"));
    const expected = source.replace("    Second[Second]\n", "");
    await waitFor(() => expect(sampleFiles.contents.get(tab)).toBe(expected));
    expect(readDiagram(tab).source).toBe(expected);
    expect(q(".review-bar")).toBeNull();
  });

  it("restores a removed line and a replacement even after an earlier insertion", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const source = before
      .replace("flowchart TD", "flowchart TD\n    %% keep")
      .replace("Edit source text", "Rename me")
      .replace("Parsed without error?", "OK?")
      .replace(
        "    EditableView --> UpdateView\n    FallbackGraphView --> UpdateView\n",
        "",
      );
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    await waitFor(() => expect(qa(".source-diff-reject")).toHaveLength(5));
    fireEvent.click(qa(".source-diff-reject")[4]);
    fireEvent.click(qa(".source-diff-reject")[2]);
    await waitFor(() => expect(q(".review-accept").disabled).toBe(false));
    fireEvent.click(q(".review-accept"));
    const expected =
      source.replace("OK?", "Parsed without error?") +
      "    FallbackGraphView --> UpdateView\n";
    await waitFor(() => expect(sampleFiles.contents.get(tab)).toBe(expected));
    expect(readDiagram(tab).source).toBe(expected);
  });

  it("closes a review after accepting and rejecting adjacent lines", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const source = `${before}    First[First]\n    Second[Second]\n`;
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    await waitFor(() => expect(qa(".source-diff-reject")).toHaveLength(2));
    fireEvent.click(qa(".source-diff-accept")[1]);
    fireEvent.click(q(".source-diff-reject"));
    await waitFor(() => expect(q(".review-bar")).toBeNull());
    expect(sampleFiles.contents.get(tab)).toBe(`${before}    Second[Second]\n`);
  });

  it("accepting all right after a line keeps the remaining changes", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    const source = `${before}    First[First]\n    Second[Second]\n`;
    act(() =>
      sampleFiles.changeOutside({ kind: "changed", path: tab, source }),
    );
    await waitFor(() => expect(q(".review-accept")?.disabled).toBe(false));
    fireEvent.click(q(".source-diff-accept"));
    expect(readDiagram(tab).pending).toBe(false);
    expect(readDiagram(tab).source).toBe(`${before}    First[First]\n`);
    fireEvent.click(q(".review-accept"));
    await settle(30);
    expect(readDiagram(tab).source).toBe(source);
    expect(sampleFiles.contents.get(tab)).toBe(source);
  });

  it("rejecting a change writes the text from before it back", async () => {
    act(() => useDiagramStore.getState().setActiveTab(tab));
    app = renderApp();
    const before = readDiagram(tab).source;
    act(() =>
      sampleFiles.changeOutside({
        kind: "changed",
        path: tab,
        source: `${before}    Extra[Extra]\n`,
      }),
    );
    await waitFor(() => expect(q(".review-bar")).not.toBe(null));
    fireEvent.click(q(".review-reject"));
    await waitFor(() => expect(sampleFiles.contents.get(tab)).toBe(before));
    expect(q(".review-bar")).toBe(null);
  });
});
