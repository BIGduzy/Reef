// Visual edits of C4 diagrams, written as text and read back the way the editor does it.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "../domain/mermaid";
import { applyEditToGraph } from "./applyEditToGraph";
import {
  diagramEditing,
  loneNodeCommand,
  newNodeCommand,
} from "./diagramEditing";
import { canConnect } from "./rules/canConnect";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const SOURCE = `C4Container
    Person(user, "User")
    System_Boundary(shop, "Shop") {
        Container(web, "Web", "React", "Shows products")
        ContainerDb(db, "Database", "Postgres")
    }
    Rel(user, web, "Uses", "HTTPS")
    Rel_D(web, db, "Reads")
`;

/**
 * Text and graph a diagram gets from a command
 *
 * @param {Object} command Edit command
 * @param {string} [source] Text of the diagram before it
 * @returns {Promise<{text: string, graph: Object}>}
 */
async function edited(command, source = SOURCE) {
  const before = await parse(source, mermaid);
  expect(before.error).toBe(null);
  const text = serialize(
    "C4",
    applyEditToGraph(before.graphModel, command),
    source,
  );
  const after = await parse(text, mermaid);
  expect(after.error).toBe(null);
  return { text, graph: after.graphModel };
}

const nodeOf = (graph, id) => graph.nodes.find((n) => n.id === id);

describe("elements", () => {
  it.each([
    ["C4Context", "System", "newSystem"],
    ["C4Container", "Container", "newContainer"],
    ["C4Component", "Component", "newComponent"],
    ["C4Deployment", "Container", "newContainer"],
  ])("adds the element a %s diagram is about", async (kind, type, id) => {
    const source = SOURCE.replace("C4Container", kind);
    const { graphModel } = await parse(source, mermaid);
    const command = newNodeCommand(diagramEditing("C4"), graphModel, "web");
    expect(command.id).toBe(id);
    const { graph } = await edited(command, source);
    expect(nodeOf(graph, id)).toMatchObject({ type, parent: "shop" });
    expect(graph.edges.at(-1)).toMatchObject({ source: "web", target: id });
  });

  it("gives a new element an id from its first name, and keeps it after that", async () => {
    const { graphModel } = await parse(SOURCE, mermaid);
    const added = applyEditToGraph(
      graphModel,
      newNodeCommand(diagramEditing("C4"), graphModel, "web"),
    );
    const named = applyEditToGraph(added, {
      kind: "setNodeLabel",
      node: "newContainer",
      label: "Mail Sérver",
    });
    expect(nodeOf(named, "mailServer").label).toBe("Mail Sérver");
    expect(named.edges.at(-1).target).toBe("mailServer");
    const renamed = applyEditToGraph(named, {
      kind: "setNodeLabel",
      node: "mailServer",
      label: "Postman",
    });
    expect(nodeOf(renamed, "mailServer").label).toBe("Postman");
  });

  it("keeps the name of an element that is given an empty one", async () => {
    const { graph } = await edited({
      kind: "setNodeLabel",
      node: "web",
      label: " ",
    });
    expect(nodeOf(graph, "web").label).toBe("Web");
  });

  it("sets and removes the technology and description", async () => {
    const set = await edited({
      kind: "setC4Text",
      item: "node",
      id: "web",
      field: "technology",
      value: "Vue ",
    });
    expect(set.text).toContain(
      'Container(web, "Web", "Vue", "Shows products")',
    );
    const removed = await edited({
      kind: "setC4Text",
      item: "node",
      id: "web",
      field: "technology",
      value: "",
    });
    expect(removed.text).toContain(
      'Container(web, "Web", "", "Shows products")',
    );
    expect(nodeOf(removed.graph, "web").technology).toBe(null);
  });

  it("makes an element a store or external", async () => {
    const queue = await edited({
      kind: "setC4Store",
      node: "db",
      store: "queue",
    });
    expect(queue.text).toContain('ContainerQueue(db, "Database"');
    const external = await edited({
      kind: "setC4External",
      node: "db",
      external: true,
    });
    expect(external.text).toContain('ContainerDb_Ext(db, "Database"');
  });

  it("drops what a type doesn't have", async () => {
    const { text } = await edited({
      kind: "setNodeType",
      node: "db",
      type: "Person",
    });
    expect(text).toContain('Person(db, "Database")');
  });

  it("gives an element colors of its own, and takes them away", async () => {
    const colored = await edited({
      kind: "setC4Colors",
      item: "node",
      id: "web",
      fill: "#ffffff",
    });
    expect(nodeOf(colored.graph, "web").ownStyle).toEqual({
      fill: "#ffffff",
      stroke: "#999999",
    });
    const bordered = await edited(
      { kind: "setC4Colors", item: "node", id: "web", stroke: "#ff0000" },
      colored.text,
    );
    const filled = await edited(
      { kind: "setC4Colors", item: "node", id: "web", fill: "#000000" },
      bordered.text,
    );
    expect(nodeOf(filled.graph, "web").ownStyle).toEqual({
      fill: "#000000",
      stroke: "#ff0000",
    });
    const reset = await edited(
      { kind: "setC4Colors", item: "node", id: "web", fill: null },
      colored.text,
    );
    expect(reset.text).not.toContain("UpdateElementStyle");
  });
});

describe("elements on their own", () => {
  it.each([null, "shop"])(
    "adds one in %s without a relation",
    async (parent) => {
      const { graphModel } = await parse(SOURCE, mermaid);
      const command = loneNodeCommand(diagramEditing("C4"), graphModel, parent);
      const { graph } = await edited(command);
      expect(nodeOf(graph, "newContainer")).toMatchObject({
        type: "Container",
        parent,
      });
      expect(graph.edges).toHaveLength(2);
    },
  );

  it("adds the first one to an empty diagram, which then needs no settings", async () => {
    const empty = (await edited({ kind: "deleteSubgraph", subgraph: "shop" }))
      .text;
    const { graph, text } = await edited(
      { kind: "deleteNode", node: "user" },
      empty,
    );
    expect(text).toContain("UpdateLayoutConfig");
    const command = loneNodeCommand(diagramEditing("C4"), graph, null);
    const after = await edited(command, text);
    expect(after.text).toBe(
      'C4Container\n    Container(newContainer, "New container")\n',
    );
  });

  it("follows an element of a dynamic diagram with one of its type", async () => {
    const source = SOURCE.replace("C4Container", "C4Dynamic").replace(
      "Container(web",
      "Component(web",
    );
    const { graphModel } = await parse(source, mermaid);
    const after = (id) =>
      newNodeCommand(diagramEditing("C4"), graphModel, id).fields.type;
    expect(after("web")).toBe("Component");
    expect(after("user")).toBe("Container");
  });
});

describe("the diagram itself", () => {
  it("gets a title on one line, and loses it again", async () => {
    const titled = await edited({
      kind: "setC4Title",
      title: " The shop; by <br/> #35; us ",
    });
    expect(titled.graph.title).toBe("The shop; by #35; us");
    const without = await edited(
      { kind: "setC4Title", title: "" },
      titled.text,
    );
    expect(without.text).not.toContain("title");
  });

  it("gets a direction, and follows the default again", async () => {
    const across = await edited({ kind: "setC4Direction", direction: "LR" });
    expect(across.text).toContain("\n    direction LR\n");
    expect(across.graph.direction).toBe("LR");
    const without = await edited(
      { kind: "setC4Direction", direction: null },
      across.text,
    );
    expect(without.text).not.toContain("direction");
  });
});

describe("boundaries", () => {
  it.each([
    ["C4Context", "Enterprise_Boundary"],
    ["C4Container", "System_Boundary"],
    ["C4Component", "Container_Boundary"],
    ["C4Deployment", "Deployment_Node"],
  ])("groups in the boundary that suits a %s diagram", async (kind, macro) => {
    const { text, graph } = await edited(
      { kind: "groupInSubgraph", item: "web", id: "Group1", label: "Group1" },
      SOURCE.replace("C4Container", kind),
    );
    expect(text).toContain(`${macro}(Group1, "Group1") {`);
    expect(nodeOf(graph, "web").parent).toBe("Group1");
    expect(graph.subgraphs.find((s) => s.id === "Group1").parent).toBe("shop");
  });

  it("gives a new boundary an id from its first name", async () => {
    const { graphModel } = await parse(SOURCE, mermaid);
    const grouped = applyEditToGraph(graphModel, {
      kind: "groupInSubgraph",
      item: "web",
      id: "Group1",
      label: "Group1",
    });
    const named = applyEditToGraph(grouped, {
      kind: "setSubgraphLabel",
      subgraph: "Group1",
      label: "Front end",
    });
    expect(nodeOf(named, "web").parent).toBe("frontEnd");
  });

  it("changes the kind of a boundary, with a technology only where it has one", async () => {
    const node = await edited({
      kind: "setC4BoundaryKind",
      subgraph: "shop",
      boundary: "Deployment_Node",
    });
    const typed = await edited(
      {
        kind: "setC4Text",
        item: "subgraph",
        id: "shop",
        field: "technology",
        value: "Ubuntu",
      },
      node.text,
    );
    expect(typed.text).toContain('Deployment_Node(shop, "Shop", "Ubuntu") {');
    const system = await edited(
      {
        kind: "setC4BoundaryKind",
        subgraph: "shop",
        boundary: "System_Boundary",
      },
      typed.text,
    );
    expect(system.text).toContain('System_Boundary(shop, "Shop") {');
  });

  it("keeps a boundary whose last element is deleted", async () => {
    const one = await edited({ kind: "deleteNode", node: "web" });
    const none = await edited({ kind: "deleteNode", node: "db" }, one.text);
    expect(none.graph.subgraphs.map((s) => s.id)).toEqual(["shop"]);
  });
});

describe("relations", () => {
  const web = "Rel_web_db_0";

  it("goes both ways and back to one way", async () => {
    const both = await edited({
      kind: "setEdgeSourceRelation",
      edge: web,
      relation: "c4Relation",
    });
    expect(both.text).toContain('BiRel(web, db, "Reads")');
    const one = await edited(
      { kind: "setEdgeSourceRelation", edge: web, relation: null },
      both.text,
    );
    expect(one.text).toContain('Rel(web, db, "Reads")');
  });

  it("swaps its ends, with the direction it is laid out in", async () => {
    const { text } = await edited({ kind: "flipEdge", edge: web });
    expect(text).toContain('Rel_U(db, web, "Reads")');
  });

  it("is written without a label", async () => {
    const { graph } = await edited({
      kind: "setEdgeLabel",
      edge: web,
      label: null,
    });
    expect(graph.edges[1]).toMatchObject({ source: "web", label: null });
  });

  it("gets colors of its own, and loses them again", async () => {
    const colored = await edited({
      kind: "setC4RelationColors",
      edge: web,
      lineColor: "#ff0000",
    });
    expect(colored.text).toContain(
      'UpdateRelStyle(web, db, $lineColor="#ff0000")',
    );
    const both = await edited(
      { kind: "setC4RelationColors", edge: web, textColor: "#00ff00" },
      colored.text,
    );
    expect(both.graph.edges[1].relationStyle).toEqual({
      lineColor: "#ff0000",
      textColor: "#00ff00",
    });
    const reset = await edited(
      { kind: "setC4RelationColors", edge: web, lineColor: null },
      both.text,
    );
    expect(reset.text).not.toContain("UpdateRelStyle");
  });

  it("reads a typed line break as a new line", async () => {
    const { graph, text } = await edited({
      kind: "setC4Text",
      item: "edge",
      id: web,
      field: "technology",
      value: "JDBC <br/> TLS",
    });
    expect(text).toContain('"JDBC<br/>TLS"');
    expect(graph.edges[1].technology).toBe("JDBC\nTLS");
  });

  it("moves a step of a dynamic diagram, which can repeat a relation", async () => {
    const source = SOURCE.replace("C4Container", "C4Dynamic");
    const moved = await edited(
      { kind: "moveC4Step", edge: web, by: -1 },
      source,
    );
    expect(moved.graph.edges.map((e) => [e.step, e.label])).toEqual([
      [1, "Reads"],
      [2, "Uses"],
    ]);
    const past = await edited({ kind: "moveC4Step", edge: web, by: 1 }, source);
    expect(past.graph.edges.map((e) => e.label)).toEqual(["Uses", "Reads"]);
    expect(canConnect(moved.graph, "web", "db")).toBe(true);
    const { graphModel } = await parse(SOURCE, mermaid);
    expect(canConnect(graphModel, "web", "db")).toBe(false);
  });
});

it("changes the kind of the diagram", async () => {
  const { text } = await edited({ kind: "setC4Kind", c4Kind: "C4Component" });
  expect(text).toMatch(/^C4Component\n/);
});

it.each([
  ["Mail Server", "mailServer"],
  ["BankBoundary0", "bankBoundary0"],
  ["Customer's computer", "customersComputer"],
  ["API Application", "apiApplication"],
  ["Mail API", "mailApi"],
  ["SystemAA", "systemAA"],
])("makes the id of %s", async (label, id) => {
  const { graphModel } = await parse(SOURCE, mermaid);
  const command = loneNodeCommand(diagramEditing("C4"), graphModel, null);
  const added = await edited(command);
  const { graph } = await edited(
    { kind: "setNodeLabel", node: "newContainer", label },
    added.text,
  );
  expect(nodeOf(graph, id)).toMatchObject({ label });
});
