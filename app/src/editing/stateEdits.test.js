import { describe, expect, it } from "vitest";
import { applyEditToGraph } from "./applyEditToGraph";
import { diagramEditing } from "./diagramEditing";

const state = (id, fields = {}) => ({
  id,
  label: id,
  type: "State",
  role: null,
  style: null,
  className: null,
  parent: null,
  ...fields,
});
const start = (scope = null) => ({
  ...state(`${scope ?? "root"}_start`, { parent: scope }),
  label: "",
  type: "Start",
  role: "Initial",
});
const transition = (source, target) => ({
  id: `T_${source}_${target}_0`,
  source,
  target,
  relation: "transition",
  label: null,
});

const GRAPH = {
  nodes: [
    start(),
    state("Idle"),
    state("Busy"),
    state("Inner", { parent: "C" }),
  ],
  edges: [transition("root_start", "Idle"), transition("Idle", "Busy")],
  subgraphs: [{ id: "C", label: "C", parent: null }],
  classDefs: [],
};

describe("state diagram edits", () => {
  it("renames a state, its transitions and notes following a plain name", () => {
    let graph = applyEditToGraph(GRAPH, {
      kind: "addStateNote",
      node: "Idle",
      text: "hi",
    });
    graph = applyEditToGraph(graph, {
      kind: "setNodeLabel",
      node: "Idle",
      label: "Waiting",
    });
    expect(graph.nodes.map((n) => n.id)).toContain("Waiting");
    expect(graph.edges.map((e) => [e.source, e.target])).toContainEqual([
      "root_start",
      "Waiting",
    ]);
    expect(graph.nodes.find((n) => n.type === "Note").attachedTo).toBe(
      "Waiting",
    );
  });

  it("keeps the id of a state renamed to a name with spaces, or to a name that is taken", () => {
    const spaced = applyEditToGraph(GRAPH, {
      kind: "setNodeLabel",
      node: "Idle",
      label: "Doing nothing",
    });
    expect(spaced.nodes.find((n) => n.id === "Idle").label).toBe(
      "Doing nothing",
    );
    const taken = applyEditToGraph(GRAPH, {
      kind: "setNodeLabel",
      node: "Idle",
      label: "C",
    });
    expect(taken.nodes.find((n) => n.id === "Idle").label).toBe("C");
  });

  it("doesn't rename a start", () => {
    expect(
      applyEditToGraph(GRAPH, {
        kind: "setNodeLabel",
        node: "root_start",
        label: "x",
      }),
    ).toBe(GRAPH);
  });

  it("adds a transition from the start and to the end of the state's own scope", () => {
    let graph = applyEditToGraph(GRAPH, {
      kind: "addScopeStart",
      node: "Inner",
    });
    graph = applyEditToGraph(graph, { kind: "addScopeEnd", node: "Inner" });
    expect(graph.nodes.find((n) => n.id === "C_start")).toMatchObject({
      type: "Start",
      role: "Initial",
      parent: "C",
    });
    expect(graph.nodes.find((n) => n.id === "C_end")).toMatchObject({
      type: "End",
      role: "End",
      parent: "C",
    });
    expect(graph.edges.map((e) => [e.source, e.target])).toEqual(
      expect.arrayContaining([
        ["C_start", "Inner"],
        ["Inner", "C_end"],
      ]),
    );
    expect(
      applyEditToGraph(graph, { kind: "addScopeEnd", node: "Inner" }),
    ).toBe(graph);
  });

  it("deletes a state with its notes, and a start that leads nowhere any more", () => {
    let graph = applyEditToGraph(GRAPH, {
      kind: "addStateNote",
      node: "Idle",
      text: "hi",
    });
    graph = applyEditToGraph(graph, { kind: "deleteNode", node: "Idle" });
    expect(graph.nodes.map((n) => n.id)).toEqual(["Busy", "Inner"]);
    expect(graph.edges).toEqual([]);
  });

  it("deletes a start with its last transition", () => {
    const graph = applyEditToGraph(GRAPH, {
      kind: "deleteEdge",
      edge: "T_root_start_Idle_0",
    });
    expect(graph.nodes.some((n) => n.id === "root_start")).toBe(false);
  });

  it("puts a note on the left of its state", () => {
    let graph = applyEditToGraph(GRAPH, {
      kind: "addStateNote",
      node: "Inner",
      text: "hi",
    });
    expect(graph.nodes.at(-1)).toMatchObject({
      id: "Inner__note",
      parent: "C",
      position: "right of",
    });
    graph = applyEditToGraph(graph, {
      kind: "setNotePosition",
      node: "Inner__note",
      position: "left of",
    });
    expect(graph.nodes.at(-1).position).toBe("left of");
  });

  it("picks the kind of a state with the number keys, but not of a start", () => {
    const rules = diagramEditing("State diagram");
    expect(rules.pickForNode(GRAPH, "Idle", 1)).toEqual({
      kind: "setNodeType",
      node: "Idle",
      type: "Choice",
    });
    expect(rules.pickForNode(GRAPH, "root_start", 1)).toBe(null);
  });

  it("adds a new state after a state, in its scope, with a transition", () => {
    const rules = diagramEditing("State diagram");
    const graph = applyEditToGraph(GRAPH, {
      kind: "addNodeFrom",
      source: "Inner",
      relation: rules.relation,
      ...rules.newNode(GRAPH.nodes),
    });
    expect(graph.nodes.at(-1)).toMatchObject({
      id: "NewState",
      type: "State",
      parent: "C",
    });
    expect(graph.edges.at(-1)).toMatchObject({
      source: "Inner",
      target: "NewState",
      relation: "transition",
    });
  });
});
