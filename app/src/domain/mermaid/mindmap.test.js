// Mindmaps read with Mermaid's parser and written back, with the examples of Mermaid's mindmap
// documentation.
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
 * What a mindmap means, without how its text writes it: each node's label, shape, icon and classes
 * and the labels of its parent
 *
 * @param {Object} graph Graph model of the mindmap
 * @returns {string[]}
 */
function meaning(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const parentOf = new Map(graph.edges.map((e) => [e.target, e.source]));
  return graph.nodes.map((n) =>
    [
      n.label,
      n.type,
      n.icon ?? "",
      n.classes ?? "",
      byId.get(parentOf.get(n.id))?.label ?? "(root)",
    ].join(" | "),
  );
}

const EXAMPLES = {
  "an overview": `mindmap
  root((mindmap))
    Origins
      Long history
      ::icon(fa fa-book)
      Popularisation
        British popular psychology author Tony Buzan
    Research
      On effectiveness<br/>and features
      On Automatic creation
        Uses
            Creative techniques
            Strategic planning
            Argument mapping
    Tools
      Pen and paper
      Mermaid
`,
  "a root at the start of the line": "mindmap\nRoot\n    A\n      B\n      C\n",
  shapes: `mindmap
    root((I am a circle))
      a[I am a square]
      b(I am a rounded square)
      c))I am a bang((
      d)I am a cloud(
      e{{I am a hexagon}}
      I am the default shape
`,
  "colors by depth": `---
config:
  mindmap:
    colorBy: depth
---
mindmap
  root((mindmap))
    origins{{Origins}}
      history[Long history]
        Popularisation
        British popular psychology author Tony Buzan
    research{{Research}}
      uses[Uses]
        Creative techniques
`,
  icons: `mindmap
    Root
        A
        ::icon(fa fa-book)
        B(B)
        ::icon(mdi mdi-skull-outline)
`,
  classes: `mindmap
    Root
        A[A]
        :::urgent large
        B(B)
        C
`,
  "uneven indentation":
    "mindmap\n    Root\n        A\n            B\n          C\n",
  markdown: `mindmap
    id1["\`**Root** with
a second line
Unicode works too: 🤓\`"]
      id2["\`The dog in **the** hog... a *very long text* that wraps to a new line\`"]
      id3[Regular labels still works]
`,
  "a tidy tree": `---
config:
  layout: tidy-tree
---
mindmap
root((mindmap is a long thing))
  A
  B
  C
  D
`,
};

describe("mindmaps from Mermaid's documentation", () => {
  for (const [name, source] of Object.entries(EXAMPLES)) {
    it(`reads and writes back ${name} with the same meaning`, async () => {
      const graph = await read(source);
      const text = serialize("Mindmap", graph, source);
      const again = await read(text);
      expect(meaning(again)).toEqual(meaning(graph));
      expect(serialize("Mindmap", again, text)).toBe(text);
    });
  }
});

describe("reading a mindmap", () => {
  it("reads every node with its shape, and a branch from each parent", async () => {
    const graph = await read(EXAMPLES.shapes);
    expect(graph.nodes.map((n) => [n.id, n.type])).toEqual([
      ["root", "Circle"],
      ["a", "Square"],
      ["b", "Rounded"],
      ["c", "Bang"],
      ["d", "Cloud"],
      ["e", "Hexagon"],
      ["I am the default shape", "Plain"],
    ]);
    expect(graph.nodes[0]).toMatchObject({
      role: "Root",
      label: "I am a circle",
    });
    expect(
      graph.edges.every((e) => e.source === "root" && e.relation === "branch"),
    ).toBe(true);
  });

  it("reads the children of a node the uneven indentation puts under it", async () => {
    const graph = await read(EXAMPLES["uneven indentation"]);
    expect(meaning(graph)).toEqual([
      "Root | Plain |  |  | (root)",
      "A | Plain |  |  | Root",
      "B | Plain |  |  | A",
      "C | Plain |  |  | A",
    ]);
  });

  it("reads icons, classes, markdown labels over several lines and line breaks", async () => {
    const icons = await read(EXAMPLES.icons);
    expect(icons.nodes.find((n) => n.id === "A").icon).toBe("fa fa-book");
    const classes = await read(EXAMPLES.classes);
    expect(classes.nodes.find((n) => n.id === "A").classes).toBe(
      "urgent large",
    );
    const markdown = await read(EXAMPLES.markdown);
    expect(markdown.nodes[0].label).toBe(
      "**Root** with\na second line\nUnicode works too: 🤓",
    );
    const overview = await read(EXAMPLES["an overview"]);
    expect(overview.nodes.find((n) => n.label.startsWith("On eff")).label).toBe(
      "On effectiveness\nand features",
    );
  });

  it("reads the front matter's tidy tree layout, and no colors the theme doesn't give", async () => {
    expect((await read(EXAMPLES["a tidy tree"])).layoutStyle).toBe("tidy-tree");
    const byDepth = await read(EXAMPLES["colors by depth"]);
    expect(byDepth.nodes.every((n) => n.style === null)).toBe(true);
  });

  it("colors each branch of the root, and the branches to its ideas, from the theme's sections", async () => {
    const graph = await read(`---
config:
  theme: base
  themeVariables:
    git0: '#777777'
    cScale0: '#5c1a3b'
    cScale1: '#3d5560'
---
mindmap
  root((mindmap))
    A
      A1
    B
    C
`);
    const fill = (id) =>
      graph.nodes.find((n) => n.id === id).style?.fill ?? null;
    expect([fill("root"), fill("A"), fill("A1"), fill("B"), fill("C")]).toEqual(
      ["#777777", "#5c1a3b", "#5c1a3b", "#3d5560", null],
    );
    expect(graph.nodes.find((n) => n.id === "A").style.color).toBe("#ffffff");
    expect(graph.edges.find((e) => e.target === "A1")).toMatchObject({
      stroke: "#5c1a3b",
      depth: 2,
    });
  });

  it("colors by depth with the theme's sections", async () => {
    const graph = await read(`---
config:
  theme: base
  mindmap:
    colorBy: depth
  themeVariables:
    cScale0: '#5c1a3b'
    cScale1: '#3d5560'
---
mindmap
  root
    A
      A1
    B
`);
    const fill = (id) =>
      graph.nodes.find((n) => n.id === id).style?.fill ?? null;
    expect([fill("A"), fill("A1"), fill("B")]).toEqual([
      "#5c1a3b",
      "#3d5560",
      "#5c1a3b",
    ]);
  });

  it("gives a node whose name is taken a number after it, the same way each time", async () => {
    const graph = await read("mindmap\n  root\n    X\n      Y\n    Y\n");
    expect(graph.nodes.map((n) => n.id)).toEqual(["root", "X", "Y", "Y_2"]);
    const again = await read(serialize("Mindmap", graph));
    expect(again.nodes.map((n) => n.id)).toEqual(["root", "X", "Y", "Y_2"]);
  });
});

describe("writing a mindmap", () => {
  it("writes brackets in a plain node as entities and quotes text with brackets in a shape", async () => {
    const graph = await read("mindmap\n  root\n    a[x]\n    b\n");
    graph.nodes[2].label = "a (b) [c]";
    graph.nodes[1].label = 'say "hi" (now)';
    const text = serialize("Mindmap", graph);
    const again = await read(text);
    expect(again.nodes.map((n) => n.label)).toEqual([
      "root",
      'say "hi" (now)',
      "a (b) [c]",
    ]);
  });

  it("writes picked section colors to the theme of the front matter, keeping the rest of it", async () => {
    const source = `---
title: Plans
config:
  layout: tidy-tree
---
mindmap
  root
    A
    B
`;
    const graph = await read(source);
    graph.sectionColors = { 1: { fill: "#3d5560", color: "#ffffff" } };
    const text = serialize("Mindmap", graph, source);
    expect(text).toBe(`---
title: Plans
config:
  layout: tidy-tree
  theme: base
  themeVariables:
    cScale1: '#3d5560'
    cScaleLabel1: '#ffffff'
---
mindmap
  root
    A
    B
`);
    const again = await read(text);
    expect(again.nodes.find((n) => n.id === "B").style.fill).toBe("#3d5560");
    expect(again.layoutStyle).toBe("tidy-tree");
  });

  it("reads the palette from the theme's CSS, and each idea's color from its classes", async () => {
    const graph = await read(`---
config:
  themeCSS: '.note { stroke: red } .Wine rect, .Wine path, .Wine circle, .Wine polygon { fill: #5c1a3b !important; } .Wine text { fill: #ffffff !important; } .Wine span { color: #ffffff !important; }'
---
mindmap
  root
    A
      :::Wine large
      A1
    B
`);
    expect(graph.classDefs).toEqual([
      { name: "Wine", style: { fill: "#5c1a3b", color: "#ffffff" } },
    ]);
    const a = graph.nodes.find((n) => n.id === "A");
    expect(a).toMatchObject({ className: "Wine", classes: "large" });
    expect(a.style.fill).toBe("#5c1a3b");
    expect(graph.nodes.find((n) => n.id === "A1")).toMatchObject({
      className: null,
      style: null,
    });
    expect(graph.edges.find((e) => e.target === "A").stroke).toBe("#5c1a3b");
  });

  it("writes the palette to the theme's CSS and each idea's color among its classes, and reads them back the same", async () => {
    const source =
      "---\ntitle: Plans\nconfig:\n  themeCSS: '.note { stroke: red }'\n---\nmindmap\n  root\n    A\n    B\n";
    const graph = await read(source);
    graph.classDefs = [
      { name: "Wine", style: { fill: "#5c1a3b", color: "#ffffff" } },
    ];
    graph.nodes = graph.nodes.map((n) =>
      n.id === "B" ? { ...n, className: "Wine" } : n,
    );
    const text = serialize("Mindmap", graph, source);
    expect(text).toContain("title: Plans");
    expect(text).toContain("themeCSS: '.note { stroke: red } .Wine rect,");
    expect(text).toContain("    B\n      :::Wine\n");
    const again = await read(text);
    expect(again.classDefs).toEqual(graph.classDefs);
    expect(again.nodes.map((n) => n.className)).toEqual([null, null, "Wine"]);
    expect(serialize("Mindmap", again, text)).toBe(text);
  });

  it("turns colors an earlier Reef wrote under reef into the palette, and its branch colors into classes", async () => {
    const source = `---
reef:
  colors:
    Blue:
      fill: '#2455a3'
      color: '#ffffff'
config:
  theme: base
  themeVariables:
    cScale0: '#2455a3'
    cScaleLabel0: '#ffffff'
---
mindmap
  root
    A
      A1
    B
`;
    const graph = await read(source);
    expect(graph.classDefs.map((c) => c.name)).toEqual(["Blue"]);
    expect(graph.nodes.map((n) => n.className)).toEqual([
      null,
      "Blue",
      "Blue",
      null,
    ]);
    expect(graph.sectionColors).toEqual({});
    const text = serialize("Mindmap", graph, source);
    expect(text).not.toContain("reef:");
    expect(text).not.toContain("cScale0");
    expect(text).toContain(".Blue rect,");
    expect(text).toContain("    A\n      :::Blue\n      A1\n        :::Blue\n");
  });

  it("keeps the front matter and comments", async () => {
    const source = `---
config:
  layout: tidy-tree
---
mindmap
  root
    %% The first idea
    A
    B
`;
    const graph = await read(source);
    const text = serialize("Mindmap", graph, source);
    expect(text).toBe(source);
  });
});
