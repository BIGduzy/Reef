import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";

const SOURCE = `---
title: Zoo
---
%% What lives in the zoo?
classDiagram
    direction LR
    classDef hot fill:#f00,stroke:#900
    %% The animals
    namespace Zoo {
        class Animal~T~ {
            <<abstract>>
            +String name
            -int age$
            +eat(food) bool
            +sleep()*
        }
        class Dog:::hot
    }
    class Shape {
        <<interface>>
        +area() double
    }
    class Cat["A cat"]
    %% Dogs are animals
    Animal <|-- Dog : is a
    Shape <|.. Dog
    Dog "1" *-- "4" Leg : has
    Dog o-- Bowl
    Dog --> Owner
    Dog ..> Food
    Dog -- Tail
    Dog .. Toy
    Owner "1" -- "*" Cat
    note for Dog "Good boy"
    note "A free note"
    style Cat fill:#0f0
%% The end
`;

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const result = await parse(source, mermaid);
  expect(result.error).toBe(null);
  return result.graphModel;
};

describe("reading a class diagram", () => {
  it("reads classes with their stereotypes, generic type, members and namespace", async () => {
    const graph = await read(SOURCE);
    expect(graph.nodes.find((n) => n.id === "Animal")).toMatchObject({
      type: "Class",
      generic: "T",
      annotations: ["abstract"],
      attributes: ["+String name", "-int age$"],
      methods: ["+eat(food) bool", "+sleep()*"],
      parent: "Zoo",
    });
    expect(graph.nodes.find((n) => n.id === "Cat").label).toBe("A cat");
    expect(graph.subgraphs).toEqual([
      { id: "Zoo", label: "Zoo", parent: null },
    ]);
    expect(graph.direction).toBe("LR");
  });

  it("reads each relation with its marker at the target, its label and multiplicities", async () => {
    const graph = await read(SOURCE);
    const relation = (source, target) =>
      graph.edges.find((e) => e.source === source && e.target === target);
    expect(relation("Dog", "Animal")).toMatchObject({
      relation: "inheritance",
      label: "is a",
    });
    expect(relation("Dog", "Shape").relation).toBe("realization");
    expect(relation("Leg", "Dog")).toMatchObject({
      relation: "composition",
      sourceMultiplicity: "4",
      targetMultiplicity: "1",
    });
    expect(relation("Bowl", "Dog").relation).toBe("aggregation");
    expect(relation("Dog", "Owner").relation).toBe("association");
    expect(relation("Dog", "Food").relation).toBe("dependency");
    expect(relation("Dog", "Tail").relation).toBe("link");
    expect(relation("Dog", "Toy").relation).toBe("dashedLink");
  });

  it("reads notes as nodes, tied to their class", async () => {
    const graph = await read(SOURCE);
    const notes = graph.nodes.filter((n) => n.type === "Note");
    expect(notes.map((n) => [n.label, n.attachedTo])).toEqual([
      ["Good boy", "Dog"],
      ["A free note", null],
    ]);
    expect(graph.edges.find((e) => e.relation === "noteLink")).toMatchObject({
      target: "Dog",
    });
  });
});

/**
 * Graph with a node moved into a namespace, or out of every namespace
 *
 * @param {Object} graph Graph model
 * @param {string} id Node to move
 * @param {string|null} parent Namespace to move it into, or null
 * @returns {Object}
 */
const withParent = (graph, id, parent) => ({
  ...graph,
  nodes: graph.nodes.map((n) => (n.id === id ? { ...n, parent } : n)),
});

describe("writing a class diagram back", () => {
  it("reads dotted namespaces nested, and writes back only the ones with classes, by their full name", async () => {
    const source = `classDiagram
    namespace Company.Engineering.Backend {
        class Developer
    }
    namespace Company.Engineering {
        class TechLead
    }
    TechLead --> Developer
`;
    const graph = await read(source);
    expect(graph.subgraphs.map((s) => [s.id, s.label, s.parent])).toEqual([
      ["Company", "Company", null],
      ["Company.Engineering", "Engineering", "Company"],
      ["Company.Engineering.Backend", "Backend", "Company.Engineering"],
    ]);
    const text = serialize("Class", graph, source);
    expect(text).not.toMatch(/namespace Company \{/);
    const again = await read(text);
    expect(again.subgraphs).toEqual(graph.subgraphs);
    const parents = (g) =>
      Object.fromEntries(g.nodes.map((n) => [n.id, n.parent]));
    expect(parents(again)).toEqual(parents(graph));
  });

  it("reads lollipop interfaces as nodes tied to their class, and writes them back by name", async () => {
    const source =
      "classDiagram\n    class Class01\n    Class01 --() bar\n    Class02 --() bar\n    foo ()-- Class01\n";
    const graph = await read(source);
    const interfaces = graph.nodes.filter((n) => n.type === "Interface");
    expect(interfaces.map((n) => [n.label, n.attachedTo])).toEqual([
      ["bar", "Class01"],
      ["bar", "Class02"],
      ["foo", "Class01"],
    ]);
    const ids = new Set(graph.nodes.map((n) => n.id));
    expect(
      graph.edges.every((e) => ids.has(e.source) && ids.has(e.target)),
    ).toBe(true);
    expect(graph.edges.map((e) => e.relation)).toEqual([
      "lollipop",
      "lollipop",
      "lollipop",
    ]);
    const text = serialize("Class", graph, source);
    expect(text).not.toContain("interface0");
    expect(text).not.toMatch(/class bar|class foo/);
    const again = await read(text);
    expect(
      again.nodes
        .filter((n) => n.type === "Interface")
        .map((n) => [n.label, n.attachedTo]),
    ).toEqual(interfaces.map((n) => [n.label, n.attachedTo]));
  });

  it("writes a class moved into a namespace inside it, and one moved out after it", async () => {
    const source =
      "classDiagram\n    namespace Pets {\n        class Dog\n    }\n    class Cat\n    Dog --> Cat\n";
    const graph = await read(source);
    const moved = withParent(graph, "Cat", "Pets");
    const inside = await read(serialize("Class", moved, source));
    expect(inside.nodes.find((n) => n.id === "Cat").parent).toBe("Pets");
    const out = withParent(inside, "Dog", null);
    const outside = await read(serialize("Class", out, source));
    expect(outside.nodes.find((n) => n.id === "Dog").parent ?? null).toBe(null);
  });

  it("writes a note's lines with \\n, and reads them back as lines", async () => {
    const source =
      'classDiagram\n    class Duck\n    note for Duck "can fly\\ncan swim"\n';
    const graph = await read(source);
    const note = graph.nodes.find((n) => n.type === "Note");
    expect(note.label).toBe("can fly\ncan swim");
    const text = serialize("Class", graph, source);
    expect(text).toContain('note for Duck "can fly\\ncan swim"');
  });

  it("writes a model that reads back the same, keeping front matter, header and comments", async () => {
    const graph = await read(SOURCE);
    const text = serialize("Class", graph, SOURCE);
    const again = await read(text);
    expect(again).toEqual(graph);
    expect(
      text.startsWith(
        "---\ntitle: Zoo\n---\n%% What lives in the zoo?\nclassDiagram\n",
      ),
    ).toBe(true);
    expect(text).toContain(
      "    %% Dogs are animals\n    Animal <|-- Dog : is a",
    );
    expect(text.trimEnd().endsWith("%% The end")).toBe(true);
  });

  it("writes a new diagram with a plain header", async () => {
    const graph = await read("classDiagram\n    class A\n    A <-- B\n");
    const text = serialize("Class", graph);
    expect(text.startsWith("classDiagram\n")).toBe(true);
    expect(await read(text)).toEqual(graph);
  });
});
