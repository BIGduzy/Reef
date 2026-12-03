// @vitest-environment node
import { describe, expect, it } from "vitest";
import { diffGraphs, diffHunks, diffLines, EMPTY_GRAPH } from "./index";

describe("line differences", () => {
  it("keeps shared lines and marks the others as removed or added, removed first", () => {
    expect(diffLines("a\nb\nc\n", "a\nx\nc\nd\n")).toEqual([
      { kind: "kept", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "added", text: "x" },
      { kind: "kept", text: "c" },
      { kind: "added", text: "d" },
    ]);
  });

  it("treats an empty text as no lines", () => {
    expect(diffLines("", "a")).toEqual([{ kind: "added", text: "a" }]);
    expect(diffLines("a\n", "")).toEqual([{ kind: "removed", text: "a" }]);
  });
});

describe("line hunks", () => {
  it("are only the lines that changed, like git diff, however long the text is", () => {
    const base = Array.from({ length: 200 }, (_, i) => `line ${i}`);
    const incoming = [...base];
    incoming[50] = "changed 50";
    incoming.splice(120, 0, "new line");
    incoming.splice(180, 1);
    expect(diffHunks(base.join("\n"), incoming.join("\n"))).toEqual([
      { fromLine: 50, removedCount: 1, addedLines: ["changed 50"] },
      { fromLine: 120, removedCount: 0, addedLines: ["new line"] },
      { fromLine: 179, removedCount: 1, addedLines: [] },
    ]);
  });
});

const node = (id, fields = {}) => ({
  id,
  label: id,
  type: "Process",
  className: null,
  parent: null,
  style: null,
  ...fields,
});
const edge = (id, source, target, fields = {}) => ({
  id,
  source,
  target,
  relation: "arrow",
  label: null,
  ...fields,
});
const graph = (fields) => ({ ...EMPTY_GRAPH, ...fields });

describe("graph differences", () => {
  it("holds both versions and marks added, removed and changed nodes", () => {
    const { graph: merged, marks } = diffGraphs(
      graph({ nodes: [node("A"), node("B"), node("C")] }),
      graph({ nodes: [node("A"), node("B", { label: "Bee" }), node("D")] }),
    );
    expect(merged.nodes.map((n) => n.id)).toEqual(["A", "B", "D", "C"]);
    expect(Object.fromEntries(marks.nodes)).toEqual({
      B: "changed",
      D: "added",
      C: "removed",
    });
  });

  it("keeps the base version of each changed node and edge", () => {
    const { before } = diffGraphs(
      graph({
        nodes: [node("A", { type: "Process" })],
        edges: [edge("e1", "A", "A")],
      }),
      graph({
        nodes: [node("A", { type: "Decision" })],
        edges: [edge("e1", "A", "A", { relation: "dotted" })],
      }),
    );
    expect(before.nodes.get("A").type).toBe("Process");
    expect(before.edges.get("e1").relation).toBe("arrow");
  });

  it("knows edges by their ends, and gives a removed edge an id of its own", () => {
    const { graph: merged, marks } = diffGraphs(
      graph({
        nodes: [node("A"), node("B")],
        edges: [edge("e1", "A", "B"), edge("e2", "B", "A")],
      }),
      graph({
        nodes: [node("A"), node("B")],
        edges: [edge("e2", "A", "B", { relation: "dotted" })],
      }),
    );
    expect(merged.edges.map((e) => e.id)).toEqual(["e2", "removed:e2"]);
    expect(Object.fromEntries(marks.edges)).toEqual({
      e2: "changed",
      "removed:e2": "removed",
    });
  });

  it("marks a restyled class, not the nodes that use it", () => {
    const base = graph({
      nodes: [node("A", { className: "c", style: { fill: "#fff" } })],
      classDefs: [{ name: "c", style: { fill: "#fff" } }],
    });
    const incoming = graph({
      nodes: [node("A", { className: "c", style: { fill: "#000" } })],
      classDefs: [{ name: "c", style: { fill: "#000" } }],
    });
    const { marks, before } = diffGraphs(base, incoming);
    expect(marks.nodes.size).toBe(0);
    expect(Object.fromEntries(marks.classDefs)).toEqual({ c: "changed" });
    expect(before.classDefs.get("c").style.fill).toBe("#fff");
  });

  it("still marks a node whose own style or class changes", () => {
    const base = graph({
      nodes: [node("A", { className: "c", style: { fill: "#fff" } })],
      classDefs: [
        { name: "c", style: { fill: "#fff" } },
        { name: "d", style: { fill: "#000" } },
      ],
    });
    const incoming = graph({
      nodes: [node("A", { className: "d", style: { fill: "#000" } })],
      classDefs: base.classDefs,
    });
    const { marks, parts } = diffGraphs(base, incoming);
    expect(marks.nodes.get("A")).toBe("changed");
    expect(parts.nodes.get("A")).toMatchObject({ style: true, label: false });
  });

  it("keeps the classes of removed nodes and marks subgraphs", () => {
    const { graph: merged, marks } = diffGraphs(
      graph({
        nodes: [node("A", { className: "old", parent: "g" })],
        subgraphs: [{ id: "g", label: "Group", parent: null }],
        classDefs: [{ name: "old", style: {} }],
      }),
      EMPTY_GRAPH,
    );
    expect(merged.classDefs.map((c) => c.name)).toEqual(["old"]);
    expect(marks.subgraphs.get("g")).toBe("removed");
  });
});

describe("class diagram differences", () => {
  const cls = (id, fields = {}) => ({
    id,
    label: id,
    type: "Class",
    annotations: [],
    attributes: [],
    methods: [],
    ...fields,
  });
  const graphOf = (nodes, edges = []) => ({
    nodes,
    edges,
    subgraphs: [],
    classDefs: [],
  });

  it("a class whose members changed is changed, with its members marked line by line", () => {
    const diff = diffGraphs(
      graphOf([cls("A", { methods: ["+a()", "+b()"] })]),
      graphOf([cls("A", { methods: ["+a()", "+c()"] })]),
    );
    expect(diff.marks.nodes.get("A")).toBe("changed");
    expect(diff.parts.nodes.get("A")).toMatchObject({
      members: true,
      label: false,
    });
    expect(diff.graph.nodes[0].memberDiff.methods).toEqual([
      { kind: "kept", text: "+a()" },
      { kind: "removed", text: "+b()" },
      { kind: "added", text: "+c()" },
    ]);
  });

  it("a changed stereotype or generic type changes the class, a changed multiplicity the relation", () => {
    const edge = { id: "e", source: "A", target: "B", relation: "association" };
    const diff = diffGraphs(
      graphOf([cls("A"), cls("B")], [edge]),
      graphOf(
        [cls("A", { annotations: ["interface"] }), cls("B", { generic: "T" })],
        [{ ...edge, targetMultiplicity: "1" }],
      ),
    );
    expect(diff.marks.nodes.get("A")).toBe("changed");
    expect(diff.parts.nodes.get("B").label).toBe(true);
    expect(diff.marks.edges.size).toBeGreaterThan(0);
  });

  it("keeps the direction of the changed diagram, so both sides are laid out the same way", () => {
    const diff = diffGraphs(graphOf([cls("A")]), {
      ...graphOf([cls("A")]),
      direction: "LR",
    });
    expect(diff.graph.direction).toBe("LR");
  });
});
