// @vitest-environment node
import { describe, expect, it } from "vitest";
import { shownMember } from "../domain/classDiagram";
import { applyEditToGraph } from "./applyEditToGraph";
import {
  diagramEditing,
  newNodeCommand,
  withDefaultRelation,
} from "./diagramEditing";

const cls = (id, fields = {}) => ({
  id,
  label: id,
  type: "Class",
  role: null,
  generic: null,
  annotations: [],
  attributes: [],
  methods: [],
  style: null,
  className: null,
  parent: null,
  ...fields,
});

const GRAPH = {
  nodes: [
    cls("Animal", { attributes: ["+int age"], methods: ["+eat()"] }),
    cls("Duck"),
    {
      id: "note0",
      label: "Quacks",
      type: "Note",
      attachedTo: "Duck",
      parent: null,
    },
  ],
  edges: [
    {
      id: "L_Duck_Animal_0",
      source: "Duck",
      target: "Animal",
      relation: "inheritance",
      label: null,
      sourceMultiplicity: "1",
      targetMultiplicity: null,
    },
    {
      id: "noteLink_note0",
      source: "note0",
      target: "Duck",
      relation: "noteLink",
    },
  ],
  subgraphs: [],
  classDefs: [],
};

const apply = (command, graph = GRAPH) => applyEditToGraph(graph, command);
const node = (graph, id) => graph.nodes.find((n) => n.id === id);

describe("renaming a class", () => {
  it("a free plain name renames the class everywhere: relations and notes follow it", () => {
    const graph = apply({
      kind: "setNodeLabel",
      node: "Duck",
      label: "Mallard",
    });
    expect(node(graph, "Mallard")).toMatchObject({ label: "Mallard" });
    expect(node(graph, "Duck")).toBeUndefined();
    expect(graph.edges[0]).toMatchObject({
      source: "Mallard",
      target: "Animal",
    });
    expect(graph.edges[1].target).toBe("Mallard");
    expect(node(graph, "note0").attachedTo).toBe("Mallard");
  });

  it("a generic type typed with the name becomes the class's generic type", () => {
    const graph = apply({
      kind: "setNodeLabel",
      node: "Duck",
      label: "List<T>",
    });
    expect(node(graph, "List")).toMatchObject({ label: "List", generic: "T" });
  });

  it("a name that is taken or isn't a plain id only changes the label", () => {
    const taken = apply({
      kind: "setNodeLabel",
      node: "Duck",
      label: "Animal",
    });
    expect(node(taken, "Duck").label).toBe("Animal");
    const spaced = apply({
      kind: "setNodeLabel",
      node: "Duck",
      label: "Rubber duck",
    });
    expect(node(spaced, "Duck").label).toBe("Rubber duck");
  });
});

describe("class edits", () => {
  it("members are set one per line, trimmed and without blank lines", () => {
    const graph = apply({
      kind: "setClassMembers",
      node: "Animal",
      compartment: "methods",
      lines: ["  +eat()", "", "+sleep() bool "],
    });
    expect(node(graph, "Animal").methods).toEqual(["+eat()", "+sleep() bool"]);
    expect(node(graph, "Animal").attributes).toEqual(["+int age"]);
  });

  it("sets the stereotypes of a class", () => {
    const graph = apply({
      kind: "setClassAnnotations",
      node: "Animal",
      annotations: ["abstract"],
    });
    expect(node(graph, "Animal").annotations).toEqual(["abstract"]);
  });

  it("adding a note ties it to its class with a note link", () => {
    const graph = apply({
      kind: "addNote",
      node: "Animal",
      id: "note1",
      text: "Base",
    });
    expect(node(graph, "note1")).toMatchObject({
      type: "Note",
      label: "Base",
      attachedTo: "Animal",
    });
    expect(graph.edges.at(-1)).toMatchObject({
      source: "note1",
      target: "Animal",
      relation: "noteLink",
    });
  });

  it("sets a multiplicity, and an empty one removes it", () => {
    const set = apply({
      kind: "setEdgeMultiplicity",
      edge: "L_Duck_Animal_0",
      end: "target",
      value: " 0..* ",
    });
    expect(set.edges[0].targetMultiplicity).toBe("0..*");
    const cleared = apply({
      kind: "setEdgeMultiplicity",
      edge: "L_Duck_Animal_0",
      end: "source",
      value: "",
    });
    expect(cleared.edges[0].sourceMultiplicity).toBe(null);
  });

  it("flipping a relation swaps its ends with their multiplicities", () => {
    const graph = apply({ kind: "flipEdge", edge: "L_Duck_Animal_0" });
    expect(graph.edges[0]).toMatchObject({
      source: "Animal",
      target: "Duck",
      sourceMultiplicity: null,
      targetMultiplicity: "1",
    });
  });

  it("deleting a note link or the class leaves the note free", () => {
    const unlinked = apply({ kind: "deleteEdge", edge: "noteLink_note0" });
    expect(node(unlinked, "note0").attachedTo).toBe(null);
    const classless = apply({ kind: "deleteNode", node: "Duck" });
    expect(node(classless, "note0").attachedTo).toBe(null);
    expect(classless.edges).toEqual([]);
  });
});

describe("editing rules of a class diagram", () => {
  const rules = diagramEditing("Class");

  it("a new class is an empty class named NewClass, joined by an association", () => {
    const command = newNodeCommand(rules, GRAPH, "Animal");
    const graph = apply(command);
    expect(node(graph, "NewClass")).toMatchObject({
      type: "Class",
      label: "NewClass",
      attributes: [],
      methods: [],
    });
    expect(graph.edges.at(-1)).toMatchObject({
      source: "Animal",
      target: "NewClass",
      relation: "association",
    });
  });

  it("a new relation without a relation of its own is an association", () => {
    const command = withDefaultRelation(rules, {
      kind: "addEdge",
      source: "Animal",
      target: "Duck",
    });
    expect(command.relation).toBe("association");
  });

  it("numbers pick no stereotype or a stereotype for a class, and a relation for a relation", () => {
    expect(rules.pickForNode(GRAPH, "Animal", 1)).toEqual({
      kind: "setClassAnnotations",
      node: "Animal",
      annotations: ["interface"],
    });
    expect(rules.pickForNode(GRAPH, "Animal", 0).annotations).toEqual([]);
    expect(rules.pickForNode(GRAPH, "note0", 1)).toBe(null);
    expect(rules.pickForEdge(GRAPH.edges[0], 3)).toEqual({
      kind: "setEdgeRelation",
      edge: "L_Duck_Animal_0",
      relation: "composition",
    });
    expect(rules.pickForEdge(GRAPH.edges[1], 0)).toBe(null);
  });
});

describe("editing rules of a flowchart", () => {
  it("a new step is a process joined by a flow, as before", () => {
    const rules = diagramEditing("Flowchart");
    const graph = {
      nodes: [{ id: "A", label: "A", type: "Process" }],
      edges: [],
    };
    const command = newNodeCommand(rules, graph, "A");
    expect(command).toMatchObject({
      kind: "addNodeFrom",
      id: "Node2",
      relation: "arrow",
    });
    expect(diagramEditing("Sequence")).toBeUndefined();
  });
});

describe("members with generic types", () => {
  it("are written in tildes when typed in angle brackets", () => {
    const graph = apply({
      kind: "setClassMembers",
      node: "Animal",
      compartment: "attributes",
      lines: ["List<List<int>> position"],
    });
    expect(node(graph, "Animal").attributes).toEqual([
      "List~List~int~~ position",
    ]);
  });

  it("are shown with angle brackets, and a method's return type after a colon", () => {
    expect(shownMember("List~List~int~~ position", false)).toBe(
      "List<List<int>> position",
    );
    expect(shownMember("a~b~ c~d~", false)).toBe("a<b> c<d>");
    expect(shownMember("+getItems(Map~K, V~ m) List~T~", true)).toBe(
      "+getItems(Map<K, V> m) : List<T>",
    );
  });
});

describe("relation ends", () => {
  it("a marker at both ends can be turned on and off", () => {
    const both = apply({
      kind: "setEdgeSourceRelation",
      edge: "L_Duck_Animal_0",
      relation: "inheritance",
    });
    expect(both.edges[0].sourceRelation).toBe("inheritance");
    const one = apply(
      {
        kind: "setEdgeSourceRelation",
        edge: "L_Duck_Animal_0",
        relation: null,
      },
      both,
    );
    expect(one.edges[0].sourceRelation).toBe(null);
  });

  it("swapping the ends keeps the order the text names the classes in", () => {
    const graph = apply({ kind: "flipEdge", edge: "L_Duck_Animal_0" });
    expect(graph.edges[0].markerFirst).toBe(true);
  });
});
