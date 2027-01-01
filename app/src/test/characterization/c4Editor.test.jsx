// Tests for editing a C4 diagram in the graph view.
import { act, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addDiagram,
  commitSource,
  readDiagram,
  renderEditor,
  settle,
  waitForStartup,
} from "../harness";

const TAB = "shop.mmd";
const BASE = `C4Container
    title The shop
    Person(user, "User")
    System_Boundary(shop, "Shop") {
        Container(web, "Web", "React", "Shows products")
        ContainerDb(db, "Database", "Postgres")
    }
    System_Ext(mail, "Mail")
    Rel(user, web, "Uses", "HTTPS")
    Rel(web, db, "Reads")
    UpdateRelStyle(web, db, $lineColor="red")
`;

let view;
const q = (selector) => view.container.querySelector(selector);
const nodeEl = (id) => q(`.react-flow__node[data-id="${id}"]`);
const press = (key) =>
  act(() => {
    fireEvent.keyDown(document.body, { key });
  });
const button = (label) => document.querySelector(`[aria-label="${label}"]`);
const field = (label) =>
  [...document.querySelectorAll(".inspector-text-field")]
    .find((f) => f.querySelector("span").textContent === label)
    ?.querySelector("input, textarea");
const typeButton = (name) =>
  [...document.querySelectorAll(".class-inspector-stereotypes button")].find(
    (b) => b.textContent === name,
  );
const labelOf = (text) =>
  [...view.container.querySelectorAll(".relation-edge-label")].find((l) =>
    l.textContent.includes(text),
  );

/**
 * Selects a relation by a click on its line
 *
 * @param {string} id Id of the relation
 * @returns {void}
 */
const selectEdge = (id) =>
  fireEvent.click(q(`.react-flow__edge[data-id="${id}"]`));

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
 * Types into a rename field and presses Enter
 *
 * @param {string} selector Selector of the field
 * @param {string} value Text to type
 * @returns {Promise<void>}
 */
async function typeName(selector, value) {
  const input = await waitFor(() => {
    const found = q(selector);
    expect(found).not.toBe(null);
    return found;
  });
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
}

beforeEach(async () => {
  await waitForStartup();
  await addDiagram(TAB, BASE);
  view = await renderEditor(TAB);
});

describe("drawing a C4 diagram", () => {
  it("draws each element in its shape and color, with its type and description", () => {
    const web = nodeEl("web");
    const fillOf = (id) =>
      nodeEl(id)
        .querySelector(".graph-node")
        .style.getPropertyValue("--node-fill");
    expect(fillOf("web")).toBe("#2e78c2");
    expect(web.querySelector(".graph-node-label").textContent).toBe("Web");
    expect(web.querySelector(".c4-element-type").textContent).toBe(
      "[Container: React]",
    );
    expect(web.querySelector(".c4-element-description").textContent).toBe(
      "Shows products",
    );
    expect(nodeEl("user").querySelector(".c4-shape circle")).not.toBe(null);
    expect(nodeEl("db").querySelector(".c4-shape-line")).not.toBe(null);
    expect(fillOf("mail")).toBe("#6b6b6b");
  });

  it("draws the boundary with its type, the title and the technology of a relation", () => {
    expect(nodeEl("shop").querySelector(".subgraph-lines").textContent).toBe(
      "[System]",
    );
    expect(q(".diagram-title").textContent).toBe("The shop");
    expect(labelOf("Uses").textContent).toBe("Uses[HTTPS]");
  });

  it("draws a relation in the color it is given, with its arrow", () => {
    const path = q(
      '.react-flow__edge[data-id="Rel_web_db_0"] .react-flow__edge-path',
    );
    expect(path.style.stroke).toBe("red");
    const id = path.getAttribute("marker-end").match(/#(.*?)['")]/)[1];
    expect(document.getElementById(id).querySelector("path").style.fill).toBe(
      "red",
    );
  });

  it("has no style classes, which a C4 diagram can't have", () => {
    expect(q(".legend-panel")).toBe(null);
  });
});

describe("editing elements", () => {
  it("N adds a container, which gets its id from its name and stays selected", async () => {
    fireEvent.click(nodeEl("web"));
    press("n");
    await typeName(".graph-node-label-input", "Mail Sender");
    await waitForSource('Container(mailSender, "Mail Sender")');
    expect(readDiagram(TAB).source).toContain('Rel(web, mailSender, "")');
    await waitFor(() =>
      expect(nodeEl("mailSender").className).toContain(
        "graph-node-wrapper-selected",
      ),
    );
  });

  it("keeps what is typed before the field of a new element is there", async () => {
    fireEvent.click(q(".react-flow__pane"));
    press("n");
    for (const key of ["M", "x", "Backspace", "a", "i", "l", "1", "Enter"])
      press(key);
    await waitForSource('Container(mail1, "Mail1")');
    expect(readDiagram(TAB).source).not.toContain("Rel(user, mail1");
  });

  it("presses the keys typed after the name of a new element again once it is there", async () => {
    fireEvent.click(nodeEl("web"));
    press("n");
    for (const key of ["A", "b", "Enter", "n", "C", "d", "Enter"]) press(key);
    await waitForSource('Container(cd, "Cd")');
    expect(readDiagram(TAB).source).toContain('Container(ab, "Ab")');
    expect(readDiagram(TAB).source).toContain("Rel(ab, cd");
  });

  it("Shift+Enter in a name does nothing, so what is typed next is still the name", async () => {
    fireEvent.click(nodeEl("web"));
    press("Enter");
    const input = await waitFor(() => {
      expect(q(".graph-node-label-input")).not.toBe(null);
      return q(".graph-node-label-input");
    });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    await settle(20);
    expect(q(".graph-node-label-input")).toBe(input);
  });

  it("Escape closes the color menu, also from a color field, and keeps the selection", async () => {
    fireEvent.click(nodeEl("web"));
    fireEvent.click(button("Colors"));
    const color = document.querySelector(".class-style-menu input");
    fireEvent.keyDown(color, { key: "Escape" });
    expect(document.querySelector(".class-style-menu")).toBe(null);
    expect(nodeEl("web").className).toContain("graph-node-wrapper-selected");
  });

  it("applies typed text and the click on a button after it, also when the id changes", async () => {
    fireEvent.click(nodeEl("web"));
    press("n");
    const input = await waitFor(() => {
      expect(q(".graph-node-label-input")).not.toBe(null);
      return q(".graph-node-label-input");
    });
    fireEvent.change(input, { target: { value: "Mail" } });
    fireEvent.blur(input);
    const technology = field("Technology");
    fireEvent.change(technology, { target: { value: "Go" } });
    fireEvent.blur(technology);
    fireEvent.click(button("Queue"));
    await waitForSource('ContainerQueue(mail2, "Mail", "Go")');
  });

  it("number keys and the inspector pick a type", async () => {
    fireEvent.click(nodeEl("web"));
    press("4");
    await waitForSource('Component(web, "Web", "React", "Shows products")');
    fireEvent.click(typeButton("System"));
    await waitForSource('System(web, "Web", "Shows products")');
    expect(field("Technology")).toBe(undefined);
  });

  it("makes an element a queue and external", async () => {
    fireEvent.click(nodeEl("web"));
    fireEvent.click(button("Queue"));
    await waitForSource("ContainerQueue(web,");
    fireEvent.click(button("External"));
    await waitForSource("ContainerQueue_Ext(web,");
    fireEvent.click(button("Queue"));
    await waitForSource("Container_Ext(web,");
  });

  it("sets the technology with Enter, and Escape puts it back", async () => {
    fireEvent.click(nodeEl("web"));
    const technology = field("Technology");
    technology.focus();
    fireEvent.change(technology, { target: { value: "Vue" } });
    fireEvent.keyDown(technology, { key: "Enter" });
    await waitForSource('Container(web, "Web", "Vue", "Shows products")');

    const again = field("Technology");
    again.focus();
    fireEvent.change(again, { target: { value: "Svelte" } });
    fireEvent.keyDown(again, { key: "Escape" });
    expect(again.value).toBe("Vue");
    await settle(20);
    expect(readDiagram(TAB).source).toContain('"Vue"');
  });

  it("sets a typed description when something else is selected", async () => {
    fireEvent.click(nodeEl("mail"));
    fireEvent.change(field("Description"), {
      target: { value: "Sends\nmail" },
    });
    fireEvent.click(q(".react-flow__pane"));
    await waitForSource('System_Ext(mail, "Mail", "Sends<br/>mail")');
    expect(q(".node-inspector")).toBe(null);
  });

  it("gives an element a color and takes it away", async () => {
    fireEvent.click(nodeEl("web"));
    fireEvent.click(button("Colors"));
    fireEvent.change(document.querySelector(".class-style-menu input"), {
      target: { value: "#ffcc00" },
    });
    await waitForSource('UpdateElementStyle(web, $bgColor="#ffcc00"');
    fireEvent.click(
      await waitFor(() => {
        const reset = document.querySelector(".c4-color-reset");
        expect(reset).not.toBe(null);
        return reset;
      }),
    );
    await waitFor(() =>
      expect(readDiagram(TAB).source).not.toContain("UpdateElementStyle"),
    );
  });
});

describe("editing the title", () => {
  it("double-click edits it, and a click adds one when there is none", async () => {
    const title = q(".diagram-title-editable");
    fireEvent.click(title);
    fireEvent.click(title);
    await typeName(".diagram-title-field", "The web shop");
    await waitForSource("title The web shop\n");
    fireEvent.click(q(".diagram-title-editable"));
    fireEvent.click(q(".diagram-title-editable"));
    await typeName(".diagram-title-field", "");
    await waitFor(() => expect(readDiagram(TAB).source).not.toContain("title"));
    fireEvent.click(q(".diagram-title-empty"));
    await typeName(".diagram-title-field", "Shop");
    await waitForSource("title Shop\n");
  });
});

describe("editing boundaries", () => {
  it("G puts an element in a new boundary, which gets its id from its name and stays selected", async () => {
    fireEvent.click(nodeEl("mail"));
    press("g");
    await typeName(".subgraph-title-field", "Mail service");
    await waitForSource('System_Boundary(mailService, "Mail service") {');
    await waitFor(() =>
      expect(nodeEl("mailService").className).toContain(
        "subgraph-wrapper-selected",
      ),
    );
  });

  it("makes a boundary a deployment node with a technology", async () => {
    fireEvent.click(nodeEl("shop").querySelector(".subgraph-title"));
    fireEvent.click(typeButton("Node"));
    await waitForSource('Deployment_Node(shop, "Shop") {');
    const technology = field("Technology");
    fireEvent.change(technology, { target: { value: "Ubuntu" } });
    fireEvent.blur(technology);
    await waitForSource('Deployment_Node(shop, "Shop", "Ubuntu") {');
  });
});

describe("the direction of a boundary", () => {
  const hint = () => document.querySelector(".inspector-hint");

  it("has a hint when a relation across its border keeps it from working", async () => {
    fireEvent.click(q(".subgraph-title"));
    await waitFor(() => expect(button("Left to right")).not.toBe(null));
    expect(hint()).toBe(null);
    fireEvent.click(button("Left to right"));
    await waitForSource("direction LR");
    expect(hint()).not.toBe(null);
    await commitSource(
      TAB,
      readDiagram(TAB).source.replace(/^.*Rel\(user, web.*\n/m, ""),
    );
    await waitFor(() => expect(hint()).toBe(null));
  });
});

describe("editing relations", () => {
  it("sets the technology, goes both ways and swaps its ends, and stays selected", async () => {
    selectEdge("Rel_web_db_0");
    const technology = field("Technology");
    fireEvent.change(technology, { target: { value: "SQL" } });
    fireEvent.blur(technology);
    await waitForSource('Rel(web, db, "Reads", "SQL")');
    fireEvent.click(button("Both ways"));
    await waitForSource('BiRel(web, db, "Reads", "SQL")');
    fireEvent.click(button("Swap the ends"));
    await waitForSource('BiRel(db, web, "Reads", "SQL")');
    await waitFor(() => expect(button("Swap the ends")).not.toBe(null));
  });

  it("numbers the steps of a dynamic diagram and moves them", async () => {
    await commitSource(TAB, BASE.replace("C4Container", "C4Dynamic"));
    await waitFor(() => expect(labelOf("1: Uses")).not.toBe(undefined));
    selectEdge("Rel_web_db_0");
    expect(button("Move step later").disabled).toBe(true);
    fireEvent.click(button("Move step earlier"));
    await waitFor(() => expect(labelOf("1: Reads")).not.toBe(undefined));
    expect(button("Move step earlier").disabled).toBe(true);
  });
});
