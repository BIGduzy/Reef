// Examples from Mermaid's class diagram documentation that a visual edit used to change or break.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const result = await parse(source, mermaid);
  expect(result.error).toBe(null);
  return result.graphModel;
};

/**
 * Text written back after renaming a class, the way a visual edit rewrites it
 *
 * @param {string} source Text to start from
 * @param {string} from Class to rename
 * @param {string} to New name
 * @returns {Promise<{text: string, graph: Object}>} The written text, and the graph read back from it
 */
async function renamed(source, from, to) {
  const graph = await read(source);
  const edited = {
    ...graph,
    nodes: graph.nodes.map((n) =>
      n.id === from ? { ...n, id: to, label: to } : n,
    ),
    edges: graph.edges.map((e) => ({
      ...e,
      source: e.source === from ? to : e.source,
      target: e.target === from ? to : e.target,
    })),
  };
  const text = serialize("Class", edited, source);
  return { text, graph: await read(text) };
}

describe("styles and colors", () => {
  it("writes class definitions after the classes, so Mermaid gives their style to the classes", async () => {
    const source =
      "classDiagram\n    class Animal:::someclass\n    classDef someclass fill:#f96\n";
    const { text, graph } = await renamed(source, "Animal", "Beast");
    expect(text.indexOf("class Beast:::someclass")).toBeLessThan(
      text.indexOf("classDef someclass"),
    );
    expect(text).not.toMatch(/^\s*style /m);
    expect(graph.nodes[0]).toMatchObject({
      className: "someclass",
      style: null,
    });
  });

  it("keeps the default class out of each class's own style", async () => {
    const source = `classDiagram
    class Animal
    class Mineral
    style Mineral color:red
    classDef default fill:#f96
`;
    const { text, graph } = await renamed(source, "Animal", "Beast");
    expect(text).not.toContain("style Beast");
    expect(text).toContain("style Mineral color:red");
    expect(graph.nodes.find((n) => n.id === "Beast").className).toBe(null);
  });
});

describe("text Mermaid encodes", () => {
  it("reads double quotes back as quotes, and writes them so they read the same", async () => {
    const source =
      'classDiagram\n    class G["The #quot;G#quot; class"]\n    note for G "say #quot;hi#quot;"\n';
    const graph = await read(source);
    expect(graph.nodes.find((n) => n.id === "G").label).toBe('The "G" class');
    expect(graph.nodes.find((n) => n.type === "Note").label).toBe('say "hi"');
    const again = await read(serialize("Class", graph, source));
    expect(again.nodes.find((n) => n.type === "Note").label).toBe('say "hi"');
  });

  it("writes a colon in a relation label so it still parses", async () => {
    const graph = await read("classDiagram\n    A --> B\n");
    graph.edges[0].label = "uses: a; b";
    const text = serialize("Class", graph);
    expect(text).toContain("A --> B : uses#58; a#59; b");
    const again = await read(text);
    expect(again.edges[0].label).toBe("uses: a; b");
  });

  it("writes a class name that isn't a plain id in backticks", async () => {
    const source =
      "classDiagram\n    class `Animal Class!`\n    `Animal Class!` --> Car\n";
    const { text, graph } = await renamed(source, "Car", "Truck");
    expect(text).toContain("class `Animal Class!`");
    expect(graph.edges[0]).toMatchObject({
      source: "Animal Class!",
      target: "Truck",
    });
  });
});

describe("relations", () => {
  it("keeps a relation with a marker at both ends", async () => {
    const { text, graph } = await renamed(
      "classDiagram\n    Animal <|--|> Zebra\n",
      "Zebra",
      "Horse",
    );
    expect(text).toContain("Animal <|--|> Horse");
    expect(graph.edges[0]).toMatchObject({
      relation: "inheritance",
      sourceRelation: "inheritance",
    });
  });

  it("writes a relation in the direction its text did", async () => {
    const source =
      "classDiagram\n    classA --|> classB : Inheritance\n    classC <|-- classD\n";
    const graph = await read(source);
    const text = serialize("Class", graph, source);
    expect(text).toContain("classA --|> classB : Inheritance");
    expect(text).toContain("classC <|-- classD");
  });
});

describe("namespaces", () => {
  it("keeps a namespace's label", async () => {
    const source =
      'classDiagram\n    namespace Auth["Authentication Service"] {\n        class UserService\n    }\n';
    const { text, graph } = await renamed(source, "UserService", "Users");
    expect(text).toContain('namespace Auth["Authentication Service"] {');
    expect(graph.subgraphs[0].label).toBe("Authentication Service");
  });

  it("draws namespaces flat when the front matter turns hierarchical namespaces off", async () => {
    const graph = await read(`---
config:
  class:
    hierarchicalNamespaces: false
---
classDiagram
    namespace Company.Engineering.Backend {
        class Developer
    }
    namespace Company.Product {
        class Manager
    }
`);
    expect(graph.subgraphs.map((s) => [s.id, s.label, s.parent])).toEqual([
      ["Company.Engineering.Backend", "Company.Engineering.Backend", null],
      ["Company.Product", "Company.Product", null],
    ]);
  });
});

describe("what a class diagram holds besides its classes", () => {
  it("keeps link, callback and click statements, and doesn't make up a class for them", async () => {
    const source = `classDiagram
    class Shape
    link Shape "https://www.github.com" "This is a tooltip for a link"
    class Shape2
    click Shape2 call callbackFunction() "This is a tooltip for a callback"
`;
    const { text, graph } = await renamed(source, "Shape", "Form");
    expect(text).toContain(
      'link Form "https://www.github.com" "This is a tooltip for a link"',
    );
    expect(text).toContain(
      'click Shape2 call callbackFunction() "This is a tooltip for a callback"',
    );
    expect(text).not.toContain("clickable");
    expect(graph.nodes.every((n) => n.className === null)).toBe(true);
  });

  it("reads the title and the empty members option from the front matter", async () => {
    const graph = await read(`---
title: Animal example
config:
  class:
    hideEmptyMembersBox: true
---
classDiagram
    class Animal
`);
    expect(graph.title).toBe("Animal example");
    expect(graph.nodes[0].hidesEmptyMembers).toBe(true);
  });

  it("keeps a comment above a class written without a space before its brace", async () => {
    const source = `classDiagram
    class Other
    %% The shape
    class Shape{
        +draw()
    }
`;
    const { text } = await renamed(source, "Other", "Another");
    expect(text).toMatch(/%% The shape\n\s*class Shape \{/);
  });
});
