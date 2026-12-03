// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isFontAwesome } from "../domain/mindmap";
import { applyEditToGraph } from "./applyEditToGraph";
import { branchMoves } from "./rules/nodeMoves";
import { canConnect, canAddNodeFrom } from "./rules/canConnect";
import { diagramEditing, newNodeCommand } from "./diagramEditing";

const idea = (id, type = "Plain", fields = {}) => ({
  id,
  label: id,
  type,
  role: null,
  core: false,
  icon: null,
  classes: null,
  style: null,
  className: null,
  parent: null,
  ...fields,
});
const branch = (source, target) => ({
  id: `B_${source}_${target}`,
  source,
  target,
  relation: "branch",
  label: null,
});

// root
//   A
//     A1
//     A2
//   B
const GRAPH = {
  nodes: [
    idea("root", "Circle", { role: "Root", core: true }),
    idea("A"),
    idea("A1"),
    idea("A2"),
    idea("B"),
  ],
  edges: [
    branch("root", "A"),
    branch("A", "A1"),
    branch("A", "A2"),
    branch("root", "B"),
  ],
  subgraphs: [],
  classDefs: [],
};

const apply = (command, graph = GRAPH) => applyEditToGraph(graph, command);
const ids = (graph) => graph.nodes.map((n) => n.id);
const parentOf = (graph, id) =>
  graph.edges.find((e) => e.target === id)?.source;

describe("mindmap edits", () => {
  it("renaming a plain idea renames its id, which Mermaid takes from its text", () => {
    const graph = apply({ kind: "setNodeLabel", node: "A", label: "Alpha" });
    expect(ids(graph)).toEqual(["root", "Alpha", "A1", "A2", "B"]);
    expect(parentOf(graph, "A1")).toBe("Alpha");
    expect(graph.edges[1].id).toBe("B_Alpha_A1");
  });

  it("an idea with a shape gets a plain name as its id, and keeps it when renamed", () => {
    const named = apply({
      kind: "setNodeLabel",
      node: "B",
      label: "Big plans",
    });
    const shaped = apply(
      {
        kind: "setNodeType",
        node: "Big plans",
        type: "Cloud",
      },
      named,
    );
    expect(shaped.nodes.at(-1)).toMatchObject({
      id: "Big_plans",
      type: "Cloud",
    });
    const renamed = apply(
      { kind: "setNodeLabel", node: "Big_plans", label: "Bigger plans" },
      shaped,
    );
    expect(renamed.nodes.at(-1)).toMatchObject({
      id: "Big_plans",
      label: "Bigger plans",
    });
  });

  it("adds an idea under a node, last or at a place among its children", () => {
    const last = apply({
      kind: "addNodeFrom",
      source: "A",
      fields: { label: "A3" },
    });
    expect(ids(last)).toEqual(["root", "A", "A1", "A2", "A3", "B"]);
    const first = apply({
      kind: "addNodeFrom",
      source: "A",
      index: 0,
      fields: { label: "A0" },
    });
    expect(ids(first)).toEqual(["root", "A", "A0", "A1", "A2", "B"]);
    expect(parentOf(first, "A0")).toBe("A");
  });

  it("moves a branch, with everything below it, under another idea at a place among its children", () => {
    const graph = apply({
      kind: "moveBranch",
      node: "A",
      parent: "B",
      index: 0,
    });
    expect(ids(graph)).toEqual(["root", "B", "A", "A1", "A2"]);
    expect(parentOf(graph, "A")).toBe("B");
    expect(parentOf(graph, "A1")).toBe("A");
  });

  it("refuses to move a branch under itself", () => {
    expect(
      apply({ kind: "moveBranch", node: "A", parent: "A1", index: 0 }),
    ).toBe(GRAPH);
  });

  it("deletes an idea with everything below it, but never the root or a branch on its own", () => {
    const graph = apply({ kind: "deleteNode", node: "A" });
    expect(ids(graph)).toEqual(["root", "B"]);
    expect(graph.edges).toEqual([branch("root", "B")]);
    expect(apply({ kind: "deleteNode", node: "root" })).toBe(GRAPH);
    expect(apply({ kind: "deleteEdge", edge: "B_root_A" })).toBe(GRAPH);
  });

  it("sets and removes an icon", () => {
    const set = apply({ kind: "setNodeIcon", node: "A", icon: " fa fa-book " });
    expect(set.nodes[1].icon).toBe("fa fa-book");
    const removed = apply({ kind: "setNodeIcon", node: "A", icon: "" }, set);
    expect(removed.nodes[1].icon).toBe(null);
  });
});

describe("mindmap rules", () => {
  it("only adds branches below an idea, never between two ideas", () => {
    expect(canAddNodeFrom(GRAPH, "A1")).toBe(true);
    expect(canConnect(GRAPH, "B", "A1")).toBe(false);
  });

  it("a new idea is a plain New idea, and Shift adds it right after the selected one", () => {
    const rules = diagramEditing("Mindmap");
    const command = newNodeCommand(rules, GRAPH, "A");
    expect(command).toMatchObject({
      kind: "addNodeFrom",
      source: "A",
      id: "New idea",
      relation: "branch",
    });
    expect(rules.sibling(GRAPH, "A1")).toEqual({ source: "A", index: 1 });
    expect(rules.sibling(GRAPH, "root")).toBe(null);
    expect(rules.pickForNode(GRAPH, "A", 4)).toEqual({
      kind: "setNodeType",
      node: "A",
      type: "Cloud",
    });
  });
});

describe("branch moves", () => {
  it("go under every idea outside the branch at every place, but not among its siblings", () => {
    const moves = branchMoves(GRAPH, "A");
    expect(moves.some((m) => m.parent === "A1" || m.parent === "A2")).toBe(
      false,
    );
    expect(moves.some((m) => m.parent === "root")).toBe(false);
    expect(moves).toEqual([
      { kind: "moveBranch", node: "A", parent: "B", index: 0 },
    ]);
    expect(branchMoves(GRAPH, "root")).toEqual([]);
    expect(branchMoves(GRAPH, "A1").map((m) => [m.parent, m.index])).toEqual([
      ["root", 0],
      ["root", 1],
      ["root", 2],
      ["A2", 0],
      ["B", 0],
    ]);
  });

  it("each change the mindmap", () => {
    const key = (graph) =>
      graph.nodes.map((n) => `${n.id}<${parentOf(graph, n.id) ?? ""}`).join();
    for (const move of branchMoves(GRAPH, "A2"))
      expect(key(apply(move))).not.toBe(key(GRAPH));
  });
});

describe("theme colors of the branches of the root", () => {
  const colored = {
    ...GRAPH,
    sectionColors: {
      root: { fill: "#777777", color: "#ffffff" },
      0: { fill: "#5c1a3b", color: "#ffffff" },
    },
  };

  it("stay with their branch when it moves to another place around the root", () => {
    const moved = apply(
      { kind: "moveBranch", node: "A", parent: "root", index: 1 },
      colored,
    );
    expect(moved.sectionColors).toEqual({
      root: { fill: "#777777", color: "#ffffff" },
      1: { fill: "#5c1a3b", color: "#ffffff" },
    });
  });

  it("stay with their branch when a branch before it is added or deleted", () => {
    const added = apply(
      { kind: "addNodeFrom", source: "root", index: 0, fields: { label: "Z" } },
      colored,
    );
    expect(added.sectionColors[1].fill).toBe("#5c1a3b");
    expect(added.sectionColors[0]).toBeUndefined();
    const deleted = apply({ kind: "deleteNode", node: "Z" }, added);
    expect(deleted.sectionColors[0].fill).toBe("#5c1a3b");
  });
});

describe("the palette of a mindmap", () => {
  const paletted = {
    ...GRAPH,
    classDefs: [
      { name: "Wine", style: { fill: "#5c1a3b", color: "#ffffff" } },
      { name: "Sand", style: { fill: "#fde68a", color: "#1a2630" } },
    ],
  };
  const classOf = (graph, id) => graph.nodes.find((n) => n.id === id).className;

  it("gives the picked idea a color, and the ideas below it that follow it, never its parent", () => {
    const wine = apply(
      { kind: "setNodeClass", node: "A", className: "Wine" },
      paletted,
    );
    expect(
      ["root", "A", "A1", "A2", "B"].map((id) => classOf(wine, id)),
    ).toEqual([null, "Wine", "Wine", "Wine", null]);
    const none = apply(
      { kind: "setNodeClass", node: "A", className: null },
      wine,
    );
    expect(["A", "A1", "A2"].map((id) => classOf(none, id))).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("keeps the color of an idea below that has one of its own", () => {
    const wine = apply(
      { kind: "setNodeClass", node: "A", className: "Wine" },
      paletted,
    );
    const sand = apply(
      { kind: "setNodeClass", node: "A2", className: "Sand" },
      wine,
    );
    const none = apply(
      { kind: "setNodeClass", node: "A", className: null },
      sand,
    );
    expect(["A", "A1", "A2"].map((id) => classOf(none, id))).toEqual([
      null,
      null,
      "Sand",
    ]);
  });

  it("gives a new idea its parent's color", () => {
    const wine = apply(
      { kind: "setNodeClass", node: "A", className: "Wine" },
      paletted,
    );
    const added = apply(
      { kind: "addNodeFrom", source: "A2", fields: { label: "A3" } },
      wine,
    );
    expect(classOf(added, "A3")).toBe("Wine");
  });

  it("lets a moved branch that followed its parent follow its new one", () => {
    const wine = apply(
      { kind: "setNodeClass", node: "A", className: "Wine" },
      paletted,
    );
    const sand = apply(
      { kind: "setNodeClass", node: "B", className: "Sand" },
      wine,
    );
    const moved = apply(
      { kind: "moveBranch", node: "A2", parent: "B", index: 0 },
      sand,
    );
    expect(classOf(moved, "A2")).toBe("Sand");
    const own = apply(
      { kind: "setNodeClass", node: "A1", className: "Sand" },
      sand,
    );
    const keeps = apply(
      { kind: "moveBranch", node: "A1", parent: "root", index: 0 },
      own,
    );
    expect(classOf(keeps, "A1")).toBe("Sand");
  });

  it("takes a color off its ideas when it is deleted from the legend", () => {
    const wine = apply(
      { kind: "setNodeClass", node: "A1", className: "Wine" },
      paletted,
    );
    const deleted = apply({ kind: "deleteClass", name: "Wine" }, wine);
    expect(classOf(deleted, "A1")).toBe(null);
    expect(deleted.classDefs.map((c) => c.name)).toEqual(["Sand"]);
  });
});

describe("icons", () => {
  it("are Font Awesome icons when they have one of its style classes", () => {
    for (const icon of [
      "fa fa-book",
      "fa-solid fa-book",
      "fab fa-github",
      "far fa-star",
    ])
      expect(isFontAwesome(icon), icon).toBe(true);
    for (const icon of ["mdi mdi-skull-outline", "fa-book", "book"])
      expect(isFontAwesome(icon), icon).toBe(false);
  });
});
