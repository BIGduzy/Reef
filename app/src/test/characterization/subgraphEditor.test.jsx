// Tests for editing the subgraphs of a flowchart in the graph view.
import { act, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addDiagram,
  doubleClick,
  readDiagram,
  renderEditor,
  settle,
  waitForStartup,
} from "../harness";

const TAB = "boxes.mmd";
const BASE = `flowchart TD
    classDef warm fill:#ffd8a8,stroke:#b36b00
    start([Start]) --> a
    subgraph outer [Outer]
        a[A]
        b[B]
    end
    subgraph other [Other]
        c[C]
    end
    a --> b
`;

let view;
const q = (selector) => view.container.querySelector(selector);
const title = (id) => q(`.react-flow__node[data-id="${id}"] .subgraph-title`);
const graph = () => readDiagram(TAB).graph;
const subgraph = (id) => graph().subgraphs.find((s) => s.id === id);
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

beforeEach(async () => {
  await waitForStartup();
  await addDiagram(TAB, BASE);
  view = await renderEditor(TAB);
});

describe("selecting a subgraph", () => {
  it("clicking anywhere on its box selects it, and a node in it still selects the node", () => {
    fireEvent.click(q('.react-flow__node[data-id="outer"] .subgraph-box'));
    expect(q('.react-flow__node[data-id="outer"]').className).toContain(
      "subgraph-wrapper-selected",
    );
    fireEvent.click(q('.react-flow__node[data-id="a"]'));
    expect(q('.react-flow__node[data-id="a"]').className).toContain(
      "graph-node-wrapper-selected",
    );
    expect(q('.react-flow__node[data-id="outer"]').className).not.toContain(
      "subgraph-wrapper-selected",
    );
  });

  it("clicking its title selects it and opens its inspector", () => {
    fireEvent.click(title("outer"));
    expect(q('.react-flow__node[data-id="outer"]').className).toContain(
      "subgraph-wrapper-selected",
    );
    expect(document.querySelector(".subgraph-inspector-directions")).not.toBe(
      null,
    );
  });
});

describe("editing a subgraph", () => {
  it("double-clicking its title renames it", async () => {
    doubleClick(() => title("outer"));
    const field = q(".subgraph-title-field");
    fireEvent.change(field, { target: { value: "Inside" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitForSource("subgraph outer [Inside]");
  });

  it("number keys pick its direction, and C its class", async () => {
    fireEvent.click(title("outer"));
    press("3");
    await waitForSource("        direction LR");
    press("c");
    await waitForSource("class outer warm");
    expect(subgraph("outer")).toMatchObject({
      direction: "LR",
      className: "warm",
    });
  });

  it("G puts the selected node in a new subgraph and renames it", async () => {
    fireEvent.click(q('.react-flow__node[data-id="c"]'));
    press("g");
    const field = await waitFor(() => {
      const found = q(".subgraph-title-field");
      expect(found).not.toBe(null);
      return found;
    });
    fireEvent.change(field, { target: { value: "Inner" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitForSource("subgraph Group1 [Inner]");
    expect(subgraph("Group1").parent).toBe("other");
    expect(graph().nodes.find((n) => n.id === "c").parent).toBe("Group1");
  });

  it("the inspector of a node or a subgraph puts it in a new subgraph", async () => {
    fireEvent.click(q('.react-flow__node[data-id="b"]'));
    fireEvent.click(
      document.querySelector(
        '.node-inspector [aria-label="Put in a new subgraph"]',
      ),
    );
    await waitFor(() => expect(subgraph("Group1")).toBeTruthy());
    expect(graph().nodes.find((n) => n.id === "b").parent).toBe("Group1");
    expect(q(".subgraph-title-field")).not.toBe(null);
    fireEvent.keyDown(q(".subgraph-title-field"), { key: "Escape" });

    fireEvent.click(q('.react-flow__node[data-id="other"] .subgraph-box'));
    fireEvent.click(
      document.querySelector(
        '.node-inspector [aria-label="Put in a new subgraph"]',
      ),
    );
    await waitFor(() => expect(subgraph("Group2")).toBeTruthy());
    expect(subgraph("other").parent).toBe("Group2");
  });

  it("Delete ungroups it and keeps its content; the inspector deletes it with everything in it", async () => {
    fireEvent.click(title("other"));
    press("Delete");
    await waitFor(() => expect(subgraph("other")).toBeUndefined());
    expect(graph().nodes.find((n) => n.id === "c").parent).toBe(null);

    fireEvent.click(title("outer"));
    fireEvent.click(
      document.querySelector(
        '[aria-label="Delete subgraph with everything in it"]',
      ),
    );
    await waitFor(() => expect(subgraph("outer")).toBeUndefined());
    expect(
      graph()
        .nodes.map((n) => n.id)
        .sort(),
    ).toEqual(["c", "start"]);
  });
});

describe("relations to a subgraph", () => {
  it("can be drawn onto a subgraph", async () => {
    expect(
      view.flow().isValidConnection({ source: "b", target: "other" }),
    ).toBe(true);
    view.flow().onConnect({ source: "b", target: "other" });
    await waitForSource("b --> other");
  });
});
