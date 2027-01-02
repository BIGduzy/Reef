// Tests for interacting with the graph view of a flowchart.
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConnectionPreview,
  addDiagram,
  readDiagram,
  useDiagramStore,
  renderEditor,
  settle,
  waitForStartup,
  doubleClick,
} from "../harness";

const TAB = "graph.mmd";
const BASE = `flowchart TD
    classDef Warn fill:#ffcc00,stroke:#997a00,color:#000000

    Start([Begin])
    Step[Do it]
    Check{Ok?}
    Done([End])
    Extra[Extra]

    Start --> Step
    Step -->|go| Check
    Check --> Done
`;

let view;
const q = (selector) => view.container.querySelector(selector);
const qa = (selector) => [...view.container.querySelectorAll(selector)];
const nodeEl = (id) => q(`.react-flow__node[data-id="${id}"]`);
const graph = () => readDiagram(TAB).graph;
const edgeOf = (source, target) =>
  graph().edges.find((e) => e.source === source && e.target === target);

/**
 * Types into an inline editor and presses a key (if any)
 *
 * @param {HTMLInputElement} input Inline editor to type into
 * @param {string} value Text to type
 * @param {string|null} [key] Key to press afterwards, "Enter" by default, or null to press none
 * @returns {void}
 */
function typeInto(input, value, key = "Enter") {
  fireEvent.change(input, { target: { value } });
  if (key) fireEvent.keyDown(input, { key });
}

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
afterEach(() => {
  vi.restoreAllMocks();
});

describe("node inspector", () => {
  it("clicking a node selects it and opens the inspector; clicking the canvas closes it", async () => {
    fireEvent.click(nodeEl("Step"));
    expect(nodeEl("Step").className).toContain("graph-node-wrapper-selected");
    const buttons = [
      ...document.querySelectorAll(".node-inspector .node-type-button"),
    ].map((b) => b.textContent);
    expect(buttons).toEqual(["Process", "Decision", "Terminator"]);
    expect(
      document.querySelector(".node-inspector .inspector-delete"),
    ).not.toBe(null);
    expect(
      document.querySelectorAll(".node-inspector .node-class-swatch"),
    ).toHaveLength(1);

    fireEvent.click(q(".react-flow__pane"));
    expect(document.querySelector(".node-inspector")).toBe(null);
    expect(nodeEl("Step").className).not.toContain(
      "graph-node-wrapper-selected",
    );
  });

  it("a type button sets the node type", async () => {
    fireEvent.click(nodeEl("Step"));
    const decision = [
      ...document.querySelectorAll(".node-inspector .node-type-button"),
    ].find((b) => b.textContent === "Decision");
    fireEvent.click(decision);
    await waitForSource("    Step{Do it}");
  });

  it("a node type the node's relations don't fit can't be picked", () => {
    fireEvent.click(nodeEl("Step"));
    const button = (label) =>
      [...document.querySelectorAll(".node-inspector .node-type-button")].find(
        (b) => b.textContent === label,
      );
    // Step has relations going in and out, so it can't become a Start or End.
    expect(button("Terminator").disabled).toBe(true);
    expect(button("Decision").disabled).toBe(false);
  });

  it("a class swatch assigns the class; the same swatch again clears it", async () => {
    fireEvent.click(nodeEl("Step"));
    fireEvent.click(
      document.querySelector(".node-inspector .node-class-swatch"),
    );
    await waitForSource("    Step[Do it]:::Warn");
    fireEvent.click(
      document.querySelector(".node-inspector .node-class-swatch"),
    );
    await waitFor(() =>
      expect(graph().nodes.find((n) => n.id === "Step").className).toBe(null),
    );
  });

  it("delete removes the node and its relations and selects the node before it", async () => {
    fireEvent.click(nodeEl("Check"));
    fireEvent.click(
      document.querySelector(".node-inspector .inspector-delete"),
    );
    await waitFor(() =>
      expect(graph().nodes.map((n) => n.id)).not.toContain("Check"),
    );
    expect(graph().edges.map((e) => `${e.source}>${e.target}`)).toEqual([
      "Start>Step",
    ]);
    await settle();
    expect(nodeEl("Step").className).toContain("graph-node-wrapper-selected");
  });

  it("a decision node lets the pointer through outside its diamond", () => {
    expect(nodeEl("Check").style.pointerEvents).toBe("none");
    expect(nodeEl("Step").style.pointerEvents).toBe("all");
  });
});

describe("renaming a node", () => {
  it("two clicks within 400 ms open the label; Enter commits", async () => {
    doubleClick(nodeEl("Step").querySelector(".graph-node"));
    const input = q(".graph-node-label-input");
    expect(input).not.toBe(null);
    expect(document.activeElement).toBe(input);
    await typeInto(input, "Renamed");
    await waitFor(() =>
      expect(graph().nodes.find((n) => n.id === "Step").label).toBe("Renamed"),
    );
    expect(q(".graph-node-label-input")).toBe(null);
  });

  it("two clicks 400 ms or more apart do not open the label", async () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    fireEvent.click(nodeEl("Done").querySelector(".graph-node"));
    now += 400;
    fireEvent.click(nodeEl("Done").querySelector(".graph-node"));
    expect(q(".graph-node-label-input")).toBe(null);
  });

  it("selecting something else commits what was typed", async () => {
    fireEvent.click(nodeEl("Extra"));
    doubleClick(nodeEl("Extra").querySelector(".graph-node"));
    await typeInto(q(".graph-node-label-input"), "Typed", null);
    fireEvent.click(q(".react-flow__pane"));
    await waitFor(() =>
      expect(graph().nodes.find((n) => n.id === "Extra").label).toBe("Typed"),
    );
  });
});

describe("creating relations", () => {
  it("a drag starts after 5 px; dropping on an accepting node adds a relation", async () => {
    expect(view.flow().connectionDragThreshold).toBe(5);
    view
      .flow()
      .onConnectStart?.(null, { nodeId: "Step", handleType: "source" });
    view.flow().onConnect({ source: "Step", target: "Extra" });
    await waitFor(() => expect(edgeOf("Step", "Extra")).toBeTruthy());
    expect(edgeOf("Step", "Extra")).toMatchObject({
      relation: "arrow",
      label: null,
    });
  });

  it("dropping on empty canvas adds a new step, selected and renaming, unless the node is at its outgoing limit", async () => {
    view.flow().onConnectEnd(null, { fromNode: { id: "Start" }, toNode: null });
    await settle(100);
    expect(graph().nodes).toHaveLength(5);

    view.flow().onConnectEnd(null, { fromNode: { id: "Extra" }, toNode: null });
    await waitFor(() => expect(graph().nodes).toHaveLength(6));
    expect(graph().nodes.at(-1)).toMatchObject({
      label: "New step",
      type: "Process",
    });
    expect(edgeOf("Extra", graph().nodes.at(-1).id)).toBeTruthy();
    await waitFor(() => expect(q(".graph-node-label-input")).not.toBe(null));
    expect(nodeEl(graph().nodes.at(-1).id).className).toContain(
      "graph-node-wrapper-selected",
    );
  });

  it("duplicates, Start/End limits and the start node itself are refused", () => {
    const valid = (source, target) =>
      view.flow().isValidConnection({ source, target });
    view
      .flow()
      .onConnectStart?.(null, { nodeId: "Step", handleType: "source" });
    expect(valid("Step", "Extra")).toBe(true);
    // The relation already exists.
    expect(valid("Start", "Step")).toBe(false);
    // A Start node takes one outgoing relation, and Start has it already.
    expect(valid("Start", "Extra")).toBe(false);
    // A Start node takes no incoming relations.
    expect(valid("Extra", "Start")).toBe(false);
    // An End node takes no outgoing relations.
    expect(valid("Done", "Extra")).toBe(false);
    // An End node takes any number of incoming relations, also when Done has one already.
    expect(valid("Extra", "Done")).toBe(true);
    // A relation to itself is refused until the pointer leaves the node it started from.
    expect(valid("Step", "Step")).toBe(false);
    // The reverse of an existing relation is allowed.
    expect(valid("Check", "Step")).toBe(true);
  });

  it("a relation to itself is allowed once the pointer has left the start node", async () => {
    view
      .flow()
      .onConnectStart?.(null, { nodeId: "Extra", handleType: "source" });
    expect(
      view.flow().isValidConnection({ source: "Extra", target: "Extra" }),
    ).toBe(false);
    await act(async () => {
      view.flow().updateConnection({
        inProgress: true,
        isValid: null,
        from: { x: 0, y: 0 },
        fromHandle: {
          nodeId: "Extra",
          type: "source",
          id: null,
          position: "bottom",
        },
        fromPosition: "bottom",
        fromNode: view.flow().nodeLookup.get("Extra"),
        to: { x: 500, y: 500 },
        toHandle: null,
        toPosition: "top",
        toNode: null,
      });
    });
    expect(
      view.flow().isValidConnection({ source: "Extra", target: "Extra" }),
    ).toBe(true);
  });

  it("the preview shows what dropping would do", async () => {
    const fromNode = {
      id: "A",
      internals: { positionAbsolute: { x: 0, y: 0 } },
      measured: { width: 100, height: 50 },
    };
    const other = {
      id: "B",
      internals: { positionAbsolute: { x: 0, y: 200 } },
      measured: { width: 100, height: 50 },
    };
    const outcome = async (toNode, connectionStatus) => {
      const handle = render(
        <svg>
          <ConnectionPreview
            fromNode={fromNode}
            fromHandle={{ type: "source" }}
            fromPosition="bottom"
            toNode={toNode}
            toX={300}
            toY={300}
            connectionStatus={connectionStatus}
          />
        </svg>,
      );
      const className = handle.container
        .querySelector(".connection-preview")
        .getAttribute("class");
      handle.unmount();
      return className.replace("connection-preview ", "");
    };
    expect(await outcome(null, null)).toBe("connection-preview-new");
    expect(await outcome(other, "valid")).toBe("connection-preview-connect");
    expect(await outcome(other, "invalid")).toBe("connection-preview-blocked");
    expect(await outcome(fromNode, "invalid")).toBe(
      "connection-preview-origin",
    );
    expect(await outcome(fromNode, "valid")).toBe("connection-preview-loop");
  });
});

describe("reconnecting a relation", () => {
  it("pressing a line moves its nearer end; the relation hides and is not counted while moving", async () => {
    const grabs = () => qa(".relation-edge-grab");
    expect(grabs()).toHaveLength(3);
    const grab = q(
      '.react-flow__edge[data-id="' +
        edgeOf("Step", "Check").id +
        '"] .relation-edge-grab',
    );
    const numbers = grab
      .getAttribute("d")
      .match(/-?\d+(\.\d+)?/g)
      .map(Number);
    const [endX, endY] = numbers.slice(-2);

    fireEvent.mouseDown(grab, { button: 0, clientX: endX, clientY: endY });
    fireEvent.mouseMove(document, { clientX: endX + 40, clientY: endY + 40 });
    await settle();

    expect(q(".react-flow").className).toContain("is-reconnecting");
    expect(grabs()).toHaveLength(2);
    // The target end moves, so the connection starts from the source end at Step.
    expect(view.flow().connection.fromNode.id).toBe("Step");
    // The relation being moved doesn't count as a duplicate of itself.
    expect(
      view.flow().isValidConnection({ source: "Step", target: "Check" }),
    ).toBe(true);
    // A moved end may loop back to the node at the fixed end.
    expect(
      view.flow().isValidConnection({ source: "Step", target: "Step" }),
    ).toBe(true);

    fireEvent.mouseUp(document, { clientX: endX + 40, clientY: endY + 40 });
    await settle(50);
    expect(q(".react-flow").className).not.toContain("is-reconnecting");
    expect(grabs()).toHaveLength(3);
    expect(edgeOf("Step", "Check")).toBeTruthy();
  });
});

describe("relation inspector and labels", () => {
  it("clicking a relation opens its inspector; type and delete apply", async () => {
    const edgeEl = () =>
      q('.react-flow__edge[data-id="' + edgeOf("Check", "Done").id + '"]');
    fireEvent.click(edgeEl());
    const names = [
      ...document.querySelectorAll(".edge-inspector-relations button"),
    ].map((b) => b.textContent);
    expect(names).toEqual(["Flow", "Link", "Alternative"]);
    fireEvent.click(
      [...document.querySelectorAll(".edge-inspector-relations button")].find(
        (b) => b.textContent === "Alternative",
      ),
    );
    await waitForSource("    Check -.-> Done");

    fireEvent.click(edgeEl());
    fireEvent.click(
      document.querySelector(".edge-inspector .inspector-delete"),
    );
    await waitFor(() => expect(edgeOf("Check", "Done")).toBeUndefined());
    expect(document.querySelector(".edge-inspector")).toBe(null);
  });

  it("two clicks on a label open it; Enter commits trimmed text; empty removes the label", async () => {
    const label = () =>
      [...document.querySelectorAll(".relation-edge-label")].find(
        (l) => l.textContent === "go",
      );
    doubleClick(label);
    await typeInto(
      document.querySelector(".relation-edge-label-input"),
      "  next  ",
    );
    await waitFor(() => expect(edgeOf("Step", "Check")?.label).toBe("next"));

    const next = () =>
      [...document.querySelectorAll(".relation-edge-label")].find(
        (l) => l.textContent === "next",
      );
    await waitFor(() => expect(next()).toBeTruthy());
    doubleClick(next);
    await typeInto(document.querySelector(".relation-edge-label-input"), "   ");
    await waitFor(() => expect(edgeOf("Step", "Check")?.label).toBe(null));
    expect(
      [...document.querySelectorAll(".relation-edge-label")].map(
        (l) => l.textContent,
      ),
    ).toContain("+ Label");
  });
});

describe("relation labels, continued", () => {
  it("selecting something else commits the typed label", async () => {
    const label = () =>
      [...document.querySelectorAll(".relation-edge-label")].find(
        (l) => l.textContent === "go",
      );
    const edgeEl = q(
      '.react-flow__edge[data-id="' + edgeOf("Step", "Check").id + '"]',
    );
    fireEvent.click(edgeEl);
    doubleClick(label);
    await typeInto(
      document.querySelector(".relation-edge-label-input"),
      "later",
      null,
    );
    fireEvent.click(q(".react-flow__pane"));
    await waitFor(() => expect(edgeOf("Step", "Check")?.label).toBe("later"));
  });
});

describe("legend", () => {
  const swatches = () => qa(".legend-panel .legend-swatch");
  const classNames = () => graph().classDefs.map((c) => c.name);

  it("the New swatch adds a class and opens its style menu", async () => {
    fireEvent.click(swatches().at(-1));
    await waitFor(() => expect(classNames()).toContain("Class2"));
    expect(q(".class-style-menu")).not.toBe(null);
  });

  it("double-clicking the New label adds a class and opens its name for editing", async () => {
    const newLabel = qa(".legend-label").find((l) => l.textContent === "New");
    fireEvent.doubleClick(newLabel);
    await waitFor(() => expect(classNames()).toContain("Class2"));
    await waitFor(() => expect(q(".legend-label-input")).not.toBe(null));
    expect(q(".legend-label-input").defaultValue).toBe("Class2");
  });

  it("a colour change commits 300 ms after the last change; clicking outside closes the menu", async () => {
    fireEvent.click(swatches()[0]);
    const fill = q('.class-style-menu input[type="color"]');
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.input(fill, { target: { value: "#00ff00" } });
    act(() => vi.advanceTimersByTime(299));
    expect(readDiagram(TAB).source).toContain("fill:#ffcc00");
    act(() => vi.advanceTimersByTime(1));
    vi.useRealTimers();
    await waitFor(() =>
      expect(graph().classDefs[0].style.fill).toBe("#00ff00"),
    );
    expect(graph().classDefs[0].style.stroke).toBe("#009900");

    fireEvent.mouseDown(document.body);
    expect(q(".class-style-menu")).toBe(null);
  });

  it("renaming a class by double-clicking its name; empty is ignored", async () => {
    fireEvent.click(nodeEl("Step"));
    fireEvent.click(
      document.querySelector(".node-inspector .node-class-swatch"),
    );
    await waitForSource(":::Warn");
    const name = qa(".legend-label").find((l) => l.textContent === "Warn");
    fireEvent.doubleClick(name);
    typeInto(q(".legend-label-input"), "Alert", null);
    fireEvent.blur(q(".legend-label-input"));
    await waitFor(() => expect(classNames()).toEqual(["Alert"]));
    expect(graph().nodes.find((n) => n.id === "Step").className).toBe("Alert");

    const renamed = qa(".legend-label").find((l) => l.textContent === "Alert");
    fireEvent.doubleClick(renamed);
    typeInto(q(".legend-label-input"), "  ", null);
    fireEvent.blur(q(".legend-label-input"));
    await settle(100);
    expect(classNames()).toEqual(["Alert"]);
  });

  it("× deletes a class", async () => {
    fireEvent.click(q(".legend-delete"));
    await waitFor(() => expect(classNames()).toHaveLength(0));
  });
});

describe("subgraphs", () => {
  it("places the checks between scan data and report, wrapping only the displayed labels", async () => {
    cleanup();
    const label =
      "Does it have the right firmware, and did the last update work?";
    const source = `flowchart TB
    subgraph checks [Look for problems]
        online[Is it online and without errors?]
        firmware[${label}]
        charging[Are the MeterValues and transactions normal?]
    end
    known --> checks --> report
`;
    await addDiagram("scan.mmd", source);
    view = await renderEditor("scan.mmd");
    const { positioned } = useDiagramStore.getState().diagrams["scan.mmd"];
    const box = (id) => positioned.nodes.find((n) => n.id === id);
    const [checks] = positioned.subgraphs;
    expect(checks.y).toBeGreaterThan(box("known").y + box("known").height);
    expect(box("report").y).toBeGreaterThan(checks.y + checks.height);
    expect(box("firmware").width).toBeLessThan(250);
    expect(box("firmware").height).toBeGreaterThan(box("known").height);
    const shown =
      nodeEl("firmware").querySelector(".graph-node-label").textContent;
    expect(shown).toContain("\n");
    expect(shown.replaceAll("\n", " ")).toBe(label);
    doubleClick(nodeEl("firmware").querySelector(".graph-node"));
    expect(q(".graph-node-label-input").value).toBe(label);
    expect(readDiagram("scan.mmd").source).toBe(source);
  });

  it("draws a box with the subgraph's title around its nodes, behind them", async () => {
    cleanup();
    await addDiagram(
      "boxes.mmd",
      "flowchart TD\n    subgraph outer [Outer box]\n        a[A<br/>two]\n    end\n    b[B]\n    a --> b\n",
    );
    view = await renderEditor("boxes.mmd");
    expect(q(".subgraph-title").textContent).toBe("Outer box");
    const box = q('.react-flow__node[data-id="outer"]');
    expect(box.style.pointerEvents).toBe("none");
    expect(nodeEl("a").querySelector(".graph-node-label").textContent).toBe(
      "A\ntwo",
    );
  });
});

describe("keyboard", () => {
  const press = (key, extra = {}) =>
    act(() => {
      fireEvent.keyDown(document.body, { key, ...extra });
    });

  it("N on a node nothing can follow says so, and the name typed after it does nothing", () => {
    const before = readDiagram(TAB).source;
    const start = graph().nodes.find((n) => n.role === "Start");
    fireEvent.click(nodeEl(start.id));
    press("n");
    expect(q(".canvas-notice")).not.toBe(null);
    for (const key of ["D", "c", "2", "Backspace", "n"]) press(key);
    expect(q(".canvas-notice")).not.toBe(null);
    press("Enter");
    expect(q(".canvas-notice")).toBe(null);
    expect(q(".graph-node-label-input")).toBe(null);
    expect(readDiagram(TAB).source).toBe(before);
  });

  it("an arrow key selects the first node, then the nearest node in that direction", async () => {
    press("ArrowDown");
    expect(nodeEl("Start").className).toContain("graph-node-wrapper-selected");
    press("ArrowDown");
    expect(nodeEl("Step").className).toContain("graph-node-wrapper-selected");
  });

  it("Shift with an arrow key selects the nearest relation in that direction", async () => {
    fireEvent.click(nodeEl("Step"));
    press("ArrowDown", { shiftKey: true });
    await settle();
    expect(q(".edge-inspector-relation-active")).not.toBe(null);
    expect(q(".relation-edge-selected")).not.toBe(null);
  });

  it("Enter renames the selected node, Escape cancels the rename", async () => {
    fireEvent.click(nodeEl("Step"));
    press("Enter");
    const input = q(".graph-node-label-input");
    expect(input).not.toBe(null);
    fireEvent.change(input, { target: { value: "Changed" } });
    fireEvent.keyDown(input, { key: "Escape" });
    await settle();
    expect(q(".graph-node-label-input")).toBe(null);
    expect(graph().nodes.find((n) => n.id === "Step").label).toBe("Do it");
  });

  it("Delete deletes the selected node and selects the node before it", async () => {
    fireEvent.click(nodeEl("Check"));
    press("Delete");
    await waitFor(() =>
      expect(graph().nodes.some((n) => n.id === "Check")).toBe(false),
    );
    await settle();
    expect(nodeEl("Step").className).toContain("graph-node-wrapper-selected");
  });

  it("2 makes the selected node a Decision, Delete deletes it", async () => {
    fireEvent.click(nodeEl("Extra"));
    press("2");
    await waitForSource("    Extra{Extra}");
    press("Delete");
    await waitFor(() =>
      expect(graph().nodes.some((n) => n.id === "Extra")).toBe(false),
    );
  });

  it("N adds a step after the selected node, selected and renaming", async () => {
    fireEvent.click(nodeEl("Extra"));
    press("n");
    await waitFor(() => expect(q(".graph-node-label-input")).not.toBe(null));
    const id = graph().nodes.at(-1).id;
    expect(edgeOf("Extra", id)).toBeTruthy();
    typeInto(q(".graph-node-label-input"), "Next");
    await waitForSource(`${id}[Next]`);
  });

  it("R on Start moves its only relation and Escape leaves it in place", async () => {
    fireEvent.click(nodeEl("Start"));
    const before = graph().edges.length;
    press("r");
    expect(q(".relation-picker-hint").textContent).toContain(
      "Move the relation Begin → Do it",
    );
    expect(nodeEl("Step").className).toContain(
      "graph-node-wrapper-connect-target",
    );
    press("ArrowDown");
    expect(nodeEl("Check").className).toContain(
      "graph-node-wrapper-connect-target",
    );
    press("Escape");
    expect(edgeOf("Start", "Step")).toBeTruthy();
    expect(q(".relation-picker-hint")).toBeNull();
    press("r");
    press("ArrowDown");
    press("Enter");
    await waitFor(() => expect(edgeOf("Start", "Check")).toBeTruthy());
    expect(edgeOf("Start", "Step")).toBeUndefined();
    expect(graph().edges).toHaveLength(before);
    expect(nodeEl("Check").className).toContain("graph-node-wrapper-selected");
  });

  it("R picks a target with the arrow keys; Enter connects when allowed, Escape cancels", async () => {
    fireEvent.click(nodeEl("Extra"));
    press("r");
    await settle();
    const hint = q(".relation-picker-hint");
    expect(hint).not.toBe(null);
    expect(q(".graph-node-wrapper-connect-target")).not.toBe(null);
    press("Escape");
    await settle();
    expect(q(".relation-picker-hint")).toBe(null);

    press("r");
    await settle();
    const target = q(".graph-node-wrapper-connect-target").getAttribute(
      "data-id",
    );
    const isAllowed = q(".relation-picker-hint").textContent.startsWith(
      "Connect",
    );
    const before = graph().edges.length;
    press("Enter");
    if (isAllowed) {
      await waitFor(() => expect(edgeOf("Extra", target)).toBeTruthy());
      await settle();
      expect(nodeEl(target).className).toContain("graph-node-wrapper-selected");
    } else {
      await settle();
      expect(graph().edges).toHaveLength(before);
    }
  });

  it("asks before deleting a shared model relation by keyboard or inspector", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    act(() =>
      useDiagramStore.getState().updateDocument(TAB, {
        graph: { ...graph(), can: { confirmEdgeDelete: true } },
      }),
    );
    fireEvent.click(
      q('.react-flow__edge[data-id="' + edgeOf("Step", "Check").id + '"]'),
    );
    press("Delete");
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("every view"));
    expect(edgeOf("Step", "Check")).toBeTruthy();
    fireEvent.click(
      document.querySelector(".edge-inspector .inspector-delete"),
    );
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(edgeOf("Step", "Check")).toBeTruthy();
    confirm.mockReturnValue(true);
    press("Delete");
    await waitFor(() => expect(edgeOf("Step", "Check")).toBeFalsy());
  });

  it("Delete on a relation selects the node it started at", async () => {
    fireEvent.click(nodeEl("Step"));
    press("ArrowDown", { shiftKey: true });
    await settle();
    press("Delete");
    await waitFor(() => expect(edgeOf("Step", "Check")).toBeFalsy());
    await settle();
    expect(nodeEl("Step").className).toContain("graph-node-wrapper-selected");
  });

  it("keys go to the text field being typed in, not to the graph", () => {
    fireEvent.click(nodeEl("Extra"));
    const field = document.createElement("input");
    document.body.append(field);
    fireEvent.keyDown(field, { key: "Delete" });
    field.remove();
    expect(graph().nodes.some((n) => n.id === "Extra")).toBe(true);
  });
});
