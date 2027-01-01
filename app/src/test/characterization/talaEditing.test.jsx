// Tests for editing diagrams that are laid out with TALA, which runs outside the browser and can
// take long. A stand-in lays them out.
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addDiagram,
  readDiagram,
  renderApp,
  renderEditor,
  restoreStores,
  setLayoutPrograms,
  settle,
  snapshotStores,
  useConfigStore,
  useDiagramStore,
  waitForStartup,
} from "../harness";
import { heldTala, layOutInColumn } from "../standInTala";

const TAB = "tala.mmd";
const SOURCE = `flowchart TD
    A[Alpha]
    B[Beta]
    subgraph box [Box]
        C[Gamma]
    end

    A --> B
`;
const quickTala = {
  engines: async () => ["tala"],
  run: async (engine, graph) => layOutInColumn(graph),
};

let view;
let stores;
const nodeEl = (id) =>
  view.container.querySelector(`.react-flow__node[data-id="${id}"]`);
const node = (id) => readDiagram(TAB).graph.nodes.find((n) => n.id === id);
const pickTala = () =>
  act(() =>
    useConfigStore
      .getState()
      .setLayoutEngines({ plain: "tala", styled: "tala" }),
  );
const engine = () => useDiagramStore.getState().diagrams[TAB].positioned.engine;

/**
 * Middle of a node or subgraph on the screen
 *
 * @param {string} id Node or subgraph
 * @returns {{clientX: number, clientY: number}}
 */
function middleOf(id) {
  const { positioned } = useDiagramStore.getState().diagrams[TAB];
  const box = [...positioned.nodes, ...positioned.subgraphs].find(
    (b) => b.id === id,
  );
  const [x, y, zoom] = view.flow().transform;
  return {
    clientX: x + (box.x + box.width / 2) * zoom,
    clientY: y + (box.y + box.height / 2) * zoom,
  };
}

/**
 * Presses a node with Shift held and moves the pointer onto a node or subgraph
 *
 * @param {string} id Node to drag
 * @param {string} onto Node or subgraph to drag it onto
 * @returns {void}
 */
function shiftDrag(id, onto) {
  const press = { button: 0, shiftKey: true, ...middleOf(id) };
  fireEvent.pointerDown(nodeEl(id).firstElementChild, press);
  fireEvent.pointerMove(window, { shiftKey: true, ...middleOf(onto) });
}
const landing = () => view.container.querySelector(".move-landing");

beforeEach(async () => {
  await waitForStartup();
  stores = snapshotStores();
  setLayoutPrograms(quickTala);
  await addDiagram(TAB, SOURCE);
  act(() => {
    useDiagramStore.setState({ activeTab: TAB });
    useConfigStore.setState({ layoutPrograms: ["tala"] });
  });
});

afterEach(async () => {
  cleanup();
  setLayoutPrograms(quickTala);
  restoreStores(stores);
  await settle(20);
});

describe("picking TALA in the status bar", () => {
  it("shows that the diagram is being laid out, and then the new layout", async () => {
    const tala = heldTala();
    setLayoutPrograms(tala.programs);
    view = renderApp();
    const status = () => view.container.querySelector(".statusbar-layout");
    expect(status()).toBe(null);
    const dropdown = view.container.querySelector(".statusbar .dropdown");
    fireEvent.click(dropdown.querySelector(".dropdown-trigger"));
    const option = [...dropdown.querySelectorAll(".dropdown-option")].find(
      (o) => o.textContent === "TALA",
    );
    expect(option.disabled).toBe(false);
    fireEvent.click(option);
    await waitFor(() => expect(status()?.textContent).toBe("Laying out…"));
    expect(engine()).toBe("dagre");
    await act(async () => tala.runs[0].finish());
    await waitFor(() => expect(engine()).toBe("tala"));
    expect(status()).toBe(null);
  });
});

describe("editing a diagram laid out with TALA", () => {
  beforeEach(async () => {
    pickTala();
    await waitFor(() => expect(engine()).toBe("tala"));
    view = await renderEditor(TAB);
  });

  it("Shift+drag outlines the subgraph under the pointer and moves the node there on drop", async () => {
    shiftDrag("A", "box");
    expect(landing()).not.toBe(null);
    expect(node("A").parent ?? null).toBe(null);
    fireEvent.pointerUp(window);
    await waitFor(() => expect(node("A").parent).toBe("box"));
    expect(landing()).toBe(null);
  });

  it("Shift+drag onto another place at the top changes nothing", async () => {
    const before = readDiagram(TAB).source;
    shiftDrag("A", "B");
    expect(landing()).toBe(null);
    fireEvent.pointerUp(window);
    await settle(20);
    expect(readDiagram(TAB).source).toBe(before);
  });

  it("Escape cancels a Shift+drag", async () => {
    shiftDrag("A", "box");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window);
    await settle(20);
    expect(landing()).toBe(null);
    expect(node("A").parent ?? null).toBe(null);
  });

  it("N follows the new node when the layout arrives and keeps the zoom", async () => {
    const tala = heldTala();
    setLayoutPrograms(tala.programs);
    fireEvent.click(nodeEl("A"));
    await settle(250);
    await act(async () => {
      await view.flow().panZoom.setViewport({ x: 80, y: 80, zoom: 1.75 });
    });
    fireEvent.keyDown(document.body, { key: "n" });
    await waitFor(() => expect(tala.runs).toHaveLength(1));
    expect(view.flow().transform).toEqual([80, 80, 1.75]);
    await act(async () => tala.runs[0].finish());
    await waitFor(() => expect(readDiagram(TAB).graph.nodes).toHaveLength(4));
    const id = readDiagram(TAB).graph.nodes.find(
      (node) => !["A", "B", "C"].includes(node.id),
    ).id;
    await waitFor(() => {
      const { clientX, clientY } = middleOf(id);
      expect(clientX).toBeCloseTo(view.flow().width / 2, 0);
      expect(clientY).toBeCloseTo(view.flow().height / 2, 0);
      expect(view.flow().transform[2]).toBe(1.75);
    });
  });

  it("keys pressed before a new step shows don't act on the diagram", async () => {
    const tala = heldTala();
    setLayoutPrograms(tala.programs);
    fireEvent.click(nodeEl("A"));
    await settle(20);
    fireEvent.keyDown(document.body, { key: "n" });
    await waitFor(() => expect(tala.runs).toHaveLength(1));
    fireEvent.keyDown(document.body, { key: "Delete" });
    fireEvent.keyDown(document.body, { key: "n" });
    await settle(20);
    expect(tala.runs).toHaveLength(1);
    await act(async () => tala.runs[0].finish());
    await waitFor(() => expect(readDiagram(TAB).graph.nodes).toHaveLength(4));
  });
});

describe("a mindmap in the layouts of the status bar", () => {
  const MINDMAP = `mindmap
  root((Ideas))
    A[Alpha]
      A1[First]
    B[Beta]
      B1[Second]
      B2[Third]
`;
  const dropdown = () => view.container.querySelector(".statusbar .dropdown");
  const open = () =>
    fireEvent.click(dropdown().querySelector(".dropdown-trigger"));
  const options = () => [...dropdown().querySelectorAll(".dropdown-option")];

  beforeEach(async () => {
    await addDiagram(TAB, MINDMAP);
  });

  it("offers the two for trees besides Dagre and TALA, and leaves other diagrams as they are", async () => {
    view = renderApp();
    await waitFor(() => expect(engine()).toBe("radial"));
    open();
    expect(options().map((o) => [o.textContent, o.disabled])).toEqual([
      ["Radial", false],
      ["Tidy tree", false],
      ["Dagre", false],
      ["TALA", false],
    ]);
    for (const [index, name] of ["radial", "tidy-tree", "dagre", "tala"]
      .entries()
      .toArray()
      .toReversed()) {
      if (options().length === 0) open();
      fireEvent.click(options()[index]);
      await waitFor(() => expect(engine()).toBe(name));
    }
    expect(useConfigStore.getState().layoutEngines).toEqual({
      plain: "dagre",
      styled: null,
    });
  });

  it("Shift+drag with TALA outlines the idea under the pointer and puts the branch last under it", async () => {
    pickTala();
    await act(async () => addDiagram(TAB, MINDMAP));
    await waitFor(() => expect(engine()).toBe("tala"));
    view = await renderEditor(TAB);
    shiftDrag("A1", "B");
    expect(landing()).not.toBe(null);
    fireEvent.pointerUp(window);
    const childrenOfB = () =>
      readDiagram(TAB)
        .graph.edges.filter((e) => e.source === "B")
        .map((e) => e.target);
    await waitFor(() => expect(childrenOfB()).toEqual(["B1", "B2", "A1"]));
  });
});
