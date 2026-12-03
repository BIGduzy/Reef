// Tests for editing a class diagram in the graph view.
import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDiagram,
  readDiagram,
  renderEditor,
  settle,
  waitForStartup,
} from "../harness";

const TAB = "classes-edit.mmd";
const BASE = `classDiagram
    class Animal {
        <<abstract>>
        +int age
        +eat(food)$ bool
    }
    class Duck
    Animal <|-- Duck
    note for Duck "Quacks"
`;

let view;
const q = (selector) => view.container.querySelector(selector);
const nodeEl = (id) => q(`.react-flow__node[data-id="${id}"]`);
const graph = () => readDiagram(TAB).graph;
const node = (id) => graph().nodes.find((n) => n.id === id);
const press = (key, extra = {}) =>
  act(() => {
    fireEvent.keyDown(document.body, { key, ...extra });
  });

/**
 * Double-clicks a part of a class box
 *
 * The test DOM has no layout, so each part is given a box of its own: the name on top, then the
 * attributes, then the methods.
 *
 * @param {string} id Class to click
 * @param {string} part Part to click, name, attributes or methods
 * @returns {void}
 */
function doubleClickPart(id, part) {
  const tops = { name: 0, attributes: 40, methods: 80 };
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function box() {
      const top = tops[this.dataset?.part] ?? -100;
      return {
        top,
        bottom: top + 39,
        left: 0,
        right: 100,
        width: 100,
        height: 39,
      };
    },
  );
  const box = nodeEl(id).querySelector(".graph-node");
  fireEvent.click(box, { clientY: tops[part] + 10 });
  fireEvent.click(box, { clientY: tops[part] + 10 });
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

describe("class boxes", () => {
  it("show the stereotype, the name, the attributes and the methods, static ones underlined", () => {
    const box = nodeEl("Animal");
    expect(box.querySelector(".class-box-stereotype").textContent).toBe(
      "«abstract»",
    );
    expect(box.querySelector(".class-box-name").textContent).toBe("Animal");
    const members = [...box.querySelectorAll(".class-box-member")];
    expect(members.map((m) => m.textContent)).toEqual([
      "+int age",
      "+eat(food) : bool",
    ]);
    expect(members[1].className).toContain("is-static");
  });

  it("a note is drawn as a note, tied to its class", () => {
    const note = graph().nodes.find((n) => n.type === "Note");
    expect(nodeEl(note.id).querySelector(".graph-node-note")).not.toBe(null);
    expect(note.attachedTo).toBe("Duck");
  });
});

describe("editing a class in its box", () => {
  it("double-clicking the methods edits them one per line; Ctrl+Enter writes them", async () => {
    doubleClickPart("Animal", "methods");
    const field = q(".class-box-field");
    expect(field.value).toBe("+eat(food)$ bool");
    fireEvent.change(field, {
      target: { value: "+eat(food)$ bool\n+sleep()" },
    });
    fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    await waitForSource("+sleep()");
    expect(node("Animal").methods).toEqual(["+eat(food)$ bool", "+sleep()"]);
  });

  it("double-clicking the attributes edits the attributes, Escape cancels", async () => {
    doubleClickPart("Animal", "attributes");
    const field = q(".class-box-field");
    expect(field.value).toBe("+int age");
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.keyDown(field, { key: "Escape" });
    await settle();
    expect(q(".class-box-field")).toBe(null);
    expect(node("Animal").attributes).toEqual(["+int age"]);
  });

  it("double-clicking the name renames the class, and its relations follow", async () => {
    doubleClickPart("Duck", "name");
    const field = q(".class-box-name-field");
    fireEvent.change(field, { target: { value: "Mallard" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitForSource("Animal <|-- Mallard");
    expect(readDiagram(TAB).source).toContain('note for Mallard "Quacks"');
  });
});

describe("class inspector", () => {
  it("picks a stereotype, and picking it again removes it", async () => {
    fireEvent.click(nodeEl("Duck"));
    const interfaceButton = () =>
      [
        ...document.querySelectorAll(".class-inspector-stereotypes button"),
      ].find((b) => b.textContent === "«interface»");
    fireEvent.click(interfaceButton());
    await waitForSource("<<interface>>");
    expect(node("Duck").annotations).toEqual(["interface"]);
    fireEvent.click(interfaceButton());
    await waitFor(() => expect(node("Duck").annotations).toEqual([]));
    expect(readDiagram(TAB).source).not.toContain("<<interface>>");
  });

  it("adds a note for the class and edits its text right away", async () => {
    fireEvent.click(nodeEl("Animal"));
    fireEvent.click(document.querySelector('[aria-label="Add note"]'));
    const field = await waitFor(() => {
      const found = q(".graph-node-note-field");
      expect(found).not.toBe(null);
      return found;
    });
    fireEvent.change(field, { target: { value: "Base of all" } });
    fireEvent.blur(field);
    await waitForSource('note for Animal "Base of all"');
  });
});

describe("class relation inspector", () => {
  const selectRelation = async () => {
    fireEvent.click(nodeEl("Duck"));
    press("ArrowUp", { shiftKey: true });
    await settle();
  };

  it("offers the UML relations and picks one", async () => {
    await selectRelation();
    const buttons = [
      ...document.querySelectorAll(
        ".class-relation-inspector .edge-inspector-relations button",
      ),
    ];
    expect(buttons.map((b) => b.textContent)).toEqual([
      "Association",
      "Inheritance",
      "Realization",
      "Composition",
      "Aggregation",
      "Dependency",
      "Link",
      "Dashed link",
    ]);
    fireEvent.click(buttons[3]);
    await waitForSource("Animal *-- Duck");
  });

  it("sets the multiplicity at an end, which is drawn at that end", async () => {
    await selectRelation();
    const [, target] = document.querySelectorAll(
      ".class-relation-multiplicity input",
    );
    fireEvent.change(target, { target: { value: "0..*" } });
    fireEvent.keyDown(target, { key: "Enter" });
    fireEvent.blur(target);
    await waitForSource('"0..*"');
    expect(q(".relation-edge-multiplicity").textContent).toBe("0..*");
  });

  it("number keys pick a relation", async () => {
    await selectRelation();
    press("6");
    await waitForSource("Animal <.. Duck");
  });
});

describe("keyboard in a class diagram", () => {
  it("N adds a class joined by an association and renames it", async () => {
    fireEvent.click(nodeEl("Duck"));
    press("n");
    const field = await waitFor(() => {
      const found = q(".class-box-name-field");
      expect(found).not.toBe(null);
      return found;
    });
    fireEvent.change(field, { target: { value: "Pond" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitForSource("Duck --> Pond");
    expect(node("Pond")).toMatchObject({ type: "Class", attributes: [] });
  });

  it("number keys pick a stereotype, 1 removes it", async () => {
    fireEvent.click(nodeEl("Animal"));
    press("3");
    await waitFor(() =>
      expect(node("Animal").annotations).toEqual(["abstract"]),
    );
    press("1");
    await waitFor(() => expect(node("Animal").annotations).toEqual([]));
  });
});

describe("lollipop interfaces", () => {
  it("are drawn by name beside their class, and deleting the class removes them", async () => {
    const tab = "lollipops.mmd";
    await addDiagram(
      tab,
      "classDiagram\n    class Class01\n    Class01 --() bar\n    Class02 --() bar\n    foo ()-- Class01\n",
    );
    view.unmount();
    view = await renderEditor(tab);
    const names = [...view.container.querySelectorAll(".graph-node-interface")]
      .map((n) => n.textContent)
      .sort();
    expect(names).toEqual(["bar", "bar", "foo"]);
    fireEvent.click(nodeEl("Class01"));
    press("Delete");
    await waitFor(() =>
      expect(readDiagram(tab).source).not.toContain("Class01"),
    );
    expect(readDiagram(tab).source).toContain("Class02 --() bar");
    expect(readDiagram(tab).source).not.toContain("foo");
  });
});

describe("colors of classes", () => {
  it("draw a class in its style class's color, and C cycles style classes but never the default class", async () => {
    const tab = "colors.mmd";
    await addDiagram(
      tab,
      "classDiagram\n    class Animal:::warm\n    class Mineral\n    classDef warm fill:#ff9966\n    classDef cool fill:#66ccff\n    classDef default fill:#eeeeee\n",
    );
    view.unmount();
    view = await renderEditor(tab);
    const fill = (id) =>
      nodeEl(id)
        .querySelector(".graph-node")
        .style.getPropertyValue("--node-fill");
    expect(fill("Animal")).toBe("#ff9966");
    expect(fill("Mineral")).toBe("#eeeeee");
    fireEvent.click(nodeEl("Mineral"));
    const swatches = [
      ...document.querySelectorAll(".node-inspector .node-class-swatch"),
    ].map((s) => s.title);
    expect(swatches).toEqual(["warm", "cool"]);
    for (const expected of ["warm", "cool", null, "warm"]) {
      press("c");
      await waitFor(() =>
        expect(
          readDiagram(tab).graph.nodes.find((n) => n.id === "Mineral")
            .className,
        ).toBe(expected),
      );
    }
    expect(readDiagram(tab).source).not.toMatch(/^\s*style /m);
  });
});
