// Tests for editing a mindmap in the graph view.
import { act, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addDiagram,
  readDiagram,
  renderEditor,
  settle,
  waitForStartup,
} from "../harness";

const TAB = "ideas.mmd";
const BASE = `mindmap
  root((Plans))
    Travel
      ::icon(fa fa-plane)
      Rome
    Work
`;

let view;
const q = (selector) => view.container.querySelector(selector);
const nodeEl = (id) => q(`.react-flow__node[data-id="${id}"]`);
const graph = () => readDiagram(TAB).graph;
const press = (key, extra = {}) =>
  act(() => {
    fireEvent.keyDown(document.body, { key, ...extra });
  });

/**
 * Waits until the tab's source contains a piece of text, then lets the view settle
 *
 * @param {string} fragment Text the source should contain
 * @returns {Promise<void>}
 */
async function waitForSource(fragment) {
  await waitFor(() => expect(readDiagram(TAB).source).toContain(fragment));
  await settle(20);
}

/**
 * Types into the open rename field and presses Enter
 *
 * @param {string} value Text to type
 * @returns {Promise<void>}
 */
async function typeName(value) {
  const field = await waitFor(() => {
    const found = q(".graph-node-label-input");
    expect(found).not.toBe(null);
    return found;
  });
  fireEvent.change(field, { target: { value } });
  fireEvent.keyDown(field, { key: "Enter" });
}

beforeEach(async () => {
  await waitForStartup();
  await addDiagram(TAB, BASE);
  view = await renderEditor(TAB);
});

describe("drawing a mindmap", () => {
  it("draws each idea in its shape, the root standing out, with its icon", () => {
    expect(nodeEl("root").querySelector(".graph-node").className).toContain(
      "graph-node-mindmap-circle",
    );
    expect(nodeEl("root").querySelector(".graph-node").className).toContain(
      "graph-node-core",
    );
    expect(nodeEl("Rome").querySelector(".graph-node").className).toContain(
      "graph-node-mindmap-plain",
    );
    // A Font Awesome icon is drawn as the icon.
    const icon = nodeEl("Travel").querySelector("i.mindmap-icon-glyph");
    expect(icon.className).toContain("fa fa-plane");
  });
});

describe("editing a mindmap with the keyboard", () => {
  it("N adds an idea under the selected one and renames it, and the selection follows the new name", async () => {
    fireEvent.click(nodeEl("Rome"));
    press("n");
    await typeName("Colosseum");
    await waitForSource("        Colosseum");
    await waitFor(() =>
      expect(nodeEl("Colosseum").className).toContain(
        "graph-node-wrapper-selected",
      ),
    );
  });

  it("Shift+N adds an idea right after the selected one", async () => {
    fireEvent.click(nodeEl("Travel"));
    press("N", { shiftKey: true });
    await typeName("Health");
    await waitForSource(
      "    Travel\n      ::icon(fa fa-plane)\n      Rome\n    Health\n    Work",
    );
  });

  it("number keys pick a shape, which gives a plain idea a name of its own", async () => {
    fireEvent.click(nodeEl("Work"));
    press("5");
    await waitForSource("Work)Work(");
    expect(graph().nodes.find((n) => n.id === "Work").type).toBe("Cloud");
  });
});

describe("mindmap inspector", () => {
  it("deletes an idea with everything below it", async () => {
    fireEvent.click(nodeEl("Travel"));
    fireEvent.click(
      document.querySelector(
        '[aria-label="Delete idea and everything below it"]',
      ),
    );
    await waitFor(() => expect(readDiagram(TAB).source).not.toContain("Rome"));
    expect(graph().nodes.map((n) => n.id)).toEqual(["root", "Work"]);
  });

  it("the root can't be deleted", () => {
    fireEvent.click(nodeEl("root"));
    expect(
      document.querySelector(
        '[aria-label="Delete idea and everything below it"]',
      ).disabled,
    ).toBe(true);
  });

  it("sets an icon", async () => {
    fireEvent.click(nodeEl("Work"));
    const field = document.querySelector(".mindmap-inspector-icon input");
    fireEvent.change(field, { target: { value: "fa fa-briefcase" } });
    fireEvent.blur(field);
    await waitForSource("::icon(fa fa-briefcase)");
  });
});

describe("colors of a mindmap", () => {
  it("the legend adds a color, and C gives only the selected idea the next color", async () => {
    fireEvent.click(q(".legend-panel .legend-swatch"));
    await waitFor(() => expect(graph().classDefs).toHaveLength(1));
    const name = graph().classDefs[0].name;
    fireEvent.click(nodeEl("Rome"));
    press("c");
    await waitForSource(`      Rome\n        :::${name}\n`);
    expect(readDiagram(TAB).source).toContain(`.${name} rect,`);
    const classOf = (id) => graph().nodes.find((n) => n.id === id).className;
    expect([classOf("Rome"), classOf("Travel"), classOf("root")]).toEqual([
      name,
      null,
      null,
    ]);
  });

  it("recoloring an idea recolors the ideas below it that follow it", async () => {
    fireEvent.click(q(".legend-panel .legend-swatch"));
    await waitFor(() => expect(graph().classDefs).toHaveLength(1));
    const name = graph().classDefs[0].name;
    fireEvent.click(nodeEl("Travel"));
    press("c");
    await waitForSource(`      Rome\n        :::${name}\n`);
    const classOf = (id) => graph().nodes.find((n) => n.id === id).className;
    expect([classOf("Travel"), classOf("Rome"), classOf("Work")]).toEqual([
      name,
      name,
      null,
    ]);
  });
});
