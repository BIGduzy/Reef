// @vitest-environment node
import { JSDOM } from "jsdom";
import { expect, it } from "vitest";
import { layOutInColumn } from "../../test/standInTala";
import { renderDiagram } from "./renderDiagram";

async function exported(source) {
  const html = await renderDiagram(source, "reef-test");
  const document = new JSDOM(html).window.document;
  expect(document.querySelector(".mermaid,script,iframe")).toBeNull();
  return document;
}

it("draws class boxes, relation markers and multiplicities", async () => {
  const page = await exported(`classDiagram
  class Order {
    +int id
    +pay()
  }
  Order "1" *-- "1..*" Item : includes`);
  expect(page.querySelector(".class-box-name").textContent).toBe("Order");
  expect(page.querySelectorAll(".class-box-member")).toHaveLength(2);
  expect(page.querySelectorAll(".relation-edge-multiplicity")).toHaveLength(2);
  expect(page.querySelector(".relation-edge").getAttribute("marker-end")).toBe(
    "url(#reef-test-relation-diamond-filled)",
  );
});

it("draws state marks and transition labels", async () => {
  const page = await exported(
    "stateDiagram-v2\n [*] --> Open\n Open --> [*] : Close",
  );
  expect(page.querySelector(".graph-node-state-start")).toBeTruthy();
  expect(page.querySelector(".graph-node-state-end")).toBeTruthy();
  expect(page.querySelector(".relation-edge-label").textContent).toBe("Close");
});

it("draws mindmap ideas with their icons and branches", async () => {
  const page = await exported(
    "mindmap\n  root((Reef))\n    An idea\n      ::icon(fa fa-book)",
  );
  expect(page.querySelector(".graph-node-mindmap-circle").textContent).toBe(
    "Reef",
  );
  expect(page.querySelector(".mindmap-icon-glyph path")).toBeTruthy();
  expect(
    page.querySelector(".react-flow__edge-branch path").style.strokeWidth,
  ).toBe("9");
});

it("draws a C4 diagram with its elements, boundaries, technologies and colors", async () => {
  const page = await exported(`C4Container
  title Shop
  Person(user, "User", "Buys things")
  System_Boundary(shop, "Shop") {
    ContainerDb(db, "Orders", "Postgres")
  }
  Rel(user, db, "Reads", "SQL", "Once a day")
  Rel(db, shop, "Backs")
  UpdateRelStyle(user, db, $textColor="red", $lineColor="blue")`);
  expect(page.querySelector(".diagram-title").textContent).toBe("Shop");
  expect(page.querySelector(".subgraph-box-boundary")).toBeTruthy();
  expect(page.querySelector(".subgraph-lines").textContent).toContain("System");
  const user = page.querySelector('[data-node-id="user"]');
  expect(user.textContent).toContain("Buys things");
  expect(user.querySelector(".c4-shape circle")).toBeTruthy();
  expect(page.querySelector(".relation-edge-technology").textContent).toBe(
    "[SQL]",
  );
  const label = page.querySelector(".relation-edge-label");
  expect(label.title).toBe("Once a day");
  expect(label.style.color).toBe("red");
  const line = page.querySelector('[data-source="user"] .relation-edge');
  expect(line.style.stroke).toBe("blue");
  const marker = line.getAttribute("marker-end").slice("url(#".length, -1);
  expect(marker).toMatch(/^reef-test-/);
  expect(page.getElementById(marker).querySelector("path").style.fill).toBe(
    "blue",
  );
});

it("makes room for a title that is wider than the diagram", async () => {
  const title = "A title that is a lot wider than the only step below it";
  const page = await exported(
    `---\ntitle: ${title}\n---\nflowchart TD\n A[Step]`,
  );
  const width = (selector) =>
    parseFloat(page.querySelector(selector).style.width);
  expect(width('[data-reef-kind="title"]')).toBeGreaterThan(title.length * 9);
  expect(width(".reef-drawing")).toBeGreaterThan(
    width('[data-reef-kind="title"]'),
  );
});

it("uses the editor's SVG fallback for read-only diagrams", async () => {
  const page = await exported("sequenceDiagram\n Alice->>Bob: Hello");
  expect(page.querySelector("svg").textContent).toContain("Hello");
});

it("uses the requested layout and preserves node ids between engines", async () => {
  const source = "flowchart LR\n A --> B";
  const dagre = await exported(source);
  const html = await renderDiagram(source, "reef-test", {
    layout: "tala",
    runProgram: async (engine, graph) => {
      expect(engine).toBe("tala");
      expect(graph.direction).toBe("right");
      return layOutInColumn(graph);
    },
  });
  const tala = new JSDOM(html).window.document;
  expect(tala.querySelector(".reef-diagram").dataset.layout).toBe("tala");
  const second = '[data-node-id="B"]';
  expect(tala.querySelector(second).id).toBe(dagre.querySelector(second).id);
  expect(tala.querySelector(second).style.left).toBe("0px");
  expect(dagre.querySelector(second).style.left).not.toBe("0px");
});

it("lays a C4 diagram out with the requested layout", async () => {
  const html = await renderDiagram(
    'C4Context\n Boundary(b, "B") {\n System(a, "A")\n }\n Person(p, "P")\n Rel(p, a, "Uses")',
    "reef-test",
    {
      layout: "tala",
      runProgram: async (engine, graph) => layOutInColumn(graph),
    },
  );
  const page = new JSDOM(html).window.document;
  expect(page.querySelector(".reef-diagram").dataset.layout).toBe("tala");
});

it("reports an explicit engine failure without substituting Dagre", async () => {
  await expect(
    renderDiagram("flowchart LR\n A --> B", "reef-test", {
      layout: "tala",
      runProgram: async () => {
        throw new Error("TALA unavailable");
      },
    }),
  ).rejects.toThrow(/^TALA unavailable$/);
});

it.each([
  ["flowchart LR\n A --> B", "radial"],
  ["sequenceDiagram\n Alice->>Bob: Hello", "dagre"],
])("rejects a layout the diagram cannot use", async (source, layout) => {
  await expect(renderDiagram(source, "reef-test", { layout })).rejects.toThrow(
    `No ${layout} layout`,
  );
});

it.each(["radial", "tidy-tree", "dagre", "tala"])(
  "lays a mindmap out with the %s layout",
  async (layout) => {
    const html = await renderDiagram(
      "mindmap\n  root((Reef))\n    Idea",
      "reef-test",
      { layout, runProgram: async (engine, graph) => layOutInColumn(graph) },
    );
    const page = new JSDOM(html).window.document;
    expect(page.querySelector(".reef-diagram").dataset.layout).toBe(layout);
  },
);
