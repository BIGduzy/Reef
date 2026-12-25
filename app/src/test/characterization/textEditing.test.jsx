// Tests for editing the source text in the app.
import { EditorView } from "@codemirror/view";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDiagram,
  applyEdit,
  readDiagram,
  renderApp,
  sampleFiles,
  settle,
  useDiagramStore,
  waitForStartup,
} from "../harness";

const TAB = "text.mmd";
const SOURCE = "flowchart TD\n    A[Alpha] --> B[Beta]\n";

let app;
const editorView = () =>
  EditorView.findFromDOM(
    app.container.querySelector(".source-editor .cm-editor"),
  );
const panelText = () => editorView().state.doc.toString();
const shownText = () =>
  app.container.querySelector(".source-editor .cm-content").textContent;
const tabButton = (label) =>
  [...app.container.querySelectorAll(".tab")].find(
    (t) => t.querySelector(".tab-name")?.textContent === label,
  );
const nodeLabels = () =>
  [...app.container.querySelectorAll(".graph-node-label")]
    .map((l) => l.textContent)
    .sort();

// Replaces the panel's text the way typing does.
const type = (value) =>
  act(() => {
    const view = editorView();
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
      userEvent: "input",
    });
  });
const clickTab = (label) => fireEvent.click(tabButton(label));

beforeEach(async () => {
  await waitForStartup();
  await addDiagram(TAB, SOURCE);
  useDiagramStore.setState({ activeTab: TAB });
  app = renderApp();
  await waitFor(() => expect(nodeLabels()).toHaveLength(2));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("typing and committing", () => {
  it("typed text shows in the panel and its highlighting at once", () => {
    type("flowchart TD\n    A[Alpha] --> C[Gamma]\n");
    expect(panelText()).toBe("flowchart TD\n    A[Alpha] --> C[Gamma]\n");
    expect(shownText()).toContain("C[Gamma]");
  });

  it("Tab inserts four spaces at the caret", () => {
    const view = editorView();
    act(() =>
      view.dispatch({ selection: { anchor: "flowchart TD\n".length } }),
    );
    fireEvent.keyDown(view.contentDOM, { key: "Tab" });
    expect(panelText()).toBe("flowchart TD\n        A[Alpha] --> B[Beta]\n");
  });

  it("commits 300 ms after the last keystroke; the unsaved dot shows until the text is saved", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    type("flowchart TD\n    A[Alpha] --> C\n");
    expect(readDiagram(TAB).pending).toBe(true);
    expect(tabButton("text").querySelector(".tab-dot")).not.toBe(null);

    act(() => vi.advanceTimersByTime(200));
    type("flowchart TD\n    A[Alpha] --> C[Gamma]\n");
    act(() => vi.advanceTimersByTime(299));
    expect(readDiagram(TAB).pending).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(readDiagram(TAB).pending).toBe(false);

    vi.useRealTimers();
    await waitFor(() =>
      expect(readDiagram(TAB).source).toBe(
        "flowchart TD\n    A[Alpha] --> C[Gamma]\n",
      ),
    );
    await waitFor(() =>
      expect(tabButton("text").querySelector(".tab-dot")).toBe(null),
    );
    expect(sampleFiles.contents.get(TAB)).toBe(
      "flowchart TD\n    A[Alpha] --> C[Gamma]\n",
    );
  });

  it("the committed text is parsed and laid out; the previous diagram stays visible meanwhile", async () => {
    let graphViewGone = false;
    const observer = new MutationObserver(() => {
      if (!app.container.querySelector(".react-flow")) graphViewGone = true;
    });
    observer.observe(app.container, { childList: true, subtree: true });

    type("flowchart TD\n    A[Alpha] --> C[Gamma]\n    C --> D[Delta]\n");
    await waitFor(
      () => expect(nodeLabels()).toEqual(["Alpha", "Delta", "Gamma"]),
      { timeout: 6000 },
    );
    observer.disconnect();

    expect(readDiagram(TAB).graph.nodes.map((n) => n.id)).toEqual([
      "A",
      "C",
      "D",
    ]);
    expect(graphViewGone).toBe(false);
  });

  it("switching tabs commits a pending edit for the tab left and loads the other source", async () => {
    type("flowchart TD\n    A[Alpha] --> Z[Zeta]\n");
    clickTab("pie");
    expect(panelText()).toBe(
      useDiagramStore.getState().diagrams["pie.mmd"].source,
    );
    await waitFor(() =>
      expect(readDiagram(TAB).graph.nodes.map((n) => n.id)).toContain("Z"),
    );
    expect(readDiagram(TAB).pending).toBe(false);
  });
});

describe("text that does not parse", () => {
  it("shows the cleaned error and keeps the previous diagram", async () => {
    type("flowchart TD\n    A[Alpha] -->\n");
    await waitFor(() =>
      expect(app.container.querySelector(".editor-error-banner")).not.toBe(
        null,
      ),
    );
    const banner = app.container.querySelector(
      ".editor-error-banner",
    ).textContent;
    expect(banner.startsWith("Can't parse: ")).toBe(true);
    expect(banner).not.toContain("Expected: ");
    expect(banner).not.toContain(" for text:");
    expect(nodeLabels()).toEqual(["Alpha", "Beta"]);
    expect(readDiagram(TAB).graph.nodes.map((n) => n.id)).toEqual(["A", "B"]);
  });

  it("the invalid text stays in the panel, also after switching tabs and back", async () => {
    type("flowchart TD\n    A[Alpha] -->\n");
    await waitFor(() =>
      expect(app.container.querySelector(".editor-error-banner")).not.toBe(
        null,
      ),
    );
    clickTab("pie");
    clickTab("text");
    expect(panelText()).toBe("flowchart TD\n    A[Alpha] -->\n");
  });

  it("fixing the text clears the error and redraws", async () => {
    type("flowchart TD\n    A[Alpha] -->\n");
    await waitFor(() =>
      expect(app.container.querySelector(".editor-error-banner")).not.toBe(
        null,
      ),
    );
    type("flowchart TD\n    A[Alpha] --> E[Epsilon]\n");
    await waitFor(() => {
      expect(app.container.querySelector(".editor-error-banner")).toBe(null);
      expect(nodeLabels()).toEqual(["Alpha", "Epsilon"]);
    });
  });
});

describe("changes made elsewhere", () => {
  it("a visual edit replaces the panel text when nothing is pending", async () => {
    await applyEdit(TAB, { kind: "setNodeLabel", node: "B", label: "Bravo" });
    await waitFor(() => expect(panelText()).toContain("B[Bravo]"));
  });

  it("a visual edit while text is pending is overwritten by the typed text when the debounce fires", async () => {
    type("flowchart TD\n    A[Alpha] --> B[Typed]\n");
    await applyEdit(TAB, { kind: "setNodeLabel", node: "A", label: "Visual" });
    expect(panelText()).toBe("flowchart TD\n    A[Alpha] --> B[Typed]\n");
    await settle(350);
    await waitFor(() =>
      expect(
        readDiagram(TAB).graph.nodes.find((n) => n.id === "B")?.label,
      ).toBe("Typed"),
    );
    expect(readDiagram(TAB).graph.nodes.find((n) => n.id === "A").label).toBe(
      "Alpha",
    );
    expect(readDiagram(TAB).source).toBe(
      "flowchart TD\n    A[Alpha] --> B[Typed]\n",
    );
  });
});
