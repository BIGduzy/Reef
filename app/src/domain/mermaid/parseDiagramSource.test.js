// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseDiagramSource } from "./parseDiagramSource";

// Stand-ins for the loaded Mermaid instance. One returns the given diagram for any text and the
// other one's parser throws.
const mermaidReturning = ({ type, model }) => ({
  prepare: async () => ({ diagramType: type, parse: { model } }),
});
const mermaidThrowing = (message) => ({
  prepare: async () => {
    throw new Error(message);
  },
});

// A flowchart diagram in the shape Mermaid returns it.
function flowchartDiagram({ nodes, edges, classes = [], subgraphs = [] }) {
  return {
    type: "flowchart-v2",
    model: { vertices: nodes, edges, classes, subgraphs },
  };
}
const node = (id, type, extra = {}) => ({
  id,
  text: id,
  type,
  styles: [],
  classes: [],
  ...extra,
});
const edge = (start, end, extra = {}) => ({
  id: `L_${start}_${end}_0`,
  start,
  end,
  type: "arrow_point",
  stroke: "normal",
  text: "",
  ...extra,
});
const subgraph = (id, title, nodes) => ({ id, title, nodes, classes: [] });

describe("reading a flowchart", () => {
  it("gives each node its role: decisions decide, terminators start or end by their relations, the rest are steps", async () => {
    const diagram = flowchartDiagram({
      nodes: [
        node("Start", "stadium"),
        node("Step", "square"),
        node("Check", "diamond"),
        node("Done", "stadium"),
        node("Alone", "stadium"),
      ],
      edges: [
        edge("Start", "Step"),
        edge("Step", "Check"),
        edge("Check", "Done"),
      ],
    });
    const { type, graphModel, error } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect({ type, error }).toEqual({ type: "Flowchart", error: null });
    expect(
      Object.fromEntries(graphModel.nodes.map((n) => [n.id, n.type])),
    ).toEqual({
      Start: "Terminator",
      Step: "Process",
      Check: "Decision",
      Done: "Terminator",
      Alone: "Terminator",
    });
    expect(
      Object.fromEntries(graphModel.nodes.map((n) => [n.id, n.role])),
    ).toEqual({
      Start: "Start",
      Step: "Process",
      Check: "Decision",
      Done: "End",
      Alone: "Start",
    });
  });

  it("reads relation kinds and labels", async () => {
    const diagram = flowchartDiagram({
      nodes: [node("A", "square"), node("B", "square")],
      edges: [
        edge("A", "B", { text: "go" }),
        edge("A", "B", { type: "arrow_open" }),
        edge("A", "B", { stroke: "dotted" }),
        edge("A", "B", { stroke: "thick" }),
      ],
    });
    const { graphModel } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect(graphModel.edges.map((e) => [e.relation, e.label])).toEqual([
      ["arrow", "go"],
      ["open", null],
      ["dotted", null],
      ["thick", null],
    ]);
  });

  it("reads classes, including ones no node uses, and a node's class and style", async () => {
    const diagram = flowchartDiagram({
      nodes: [
        node("A", "square", {
          classes: ["Warn"],
        }),
      ],
      edges: [],
      classes: [
        { id: "Warn", styles: ["fill:#ffcc00", "color:#000000"] },
        { id: "Unused", styles: ["fill:#dbe9ff"] },
      ],
    });
    const { graphModel } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect(graphModel.nodes[0]).toMatchObject({
      className: "Warn",
      style: { fill: "#ffcc00", color: "#000000" },
    });
    expect(graphModel.classDefs).toEqual([
      { name: "Warn", style: { fill: "#ffcc00", color: "#000000" } },
      { name: "Unused", style: { fill: "#dbe9ff" } },
    ]);
  });
});

describe("reading other diagrams", () => {
  it("a type without a graph is validated and named, with no graph", async () => {
    const result = await parseDiagramSource(
      "text",
      mermaidReturning({ type: "pie", model: {} }),
    );
    expect(result).toEqual({ type: "Pie", graphModel: null, error: null });
  });
});

describe("text that does not parse", () => {
  it("drops the dump of the whole text from the message", async () => {
    const result = await parseDiagramSource(
      "text",
      mermaidThrowing("No diagram type detected for text: flowhcart TD"),
    );
    expect(result).toEqual({
      type: null,
      graphModel: null,
      error: "No diagram type detected",
    });
  });

  it("drops the list of what could have followed from the message", async () => {
    const message =
      "Error at line 2, column 7: Expected a node id, got the end of the text.\n2 |  A -->\n  |       ^\nExpected: a node id";
    const { error } = await parseDiagramSource(
      "text",
      mermaidThrowing(message),
    );
    expect(error).toBe(
      "Error at line 2, column 7: Expected a node id, got the end of the text.\n2 |  A -->\n  |       ^",
    );
  });
});

describe("subgraphs and line breaks", () => {
  it("lists subgraphs apart from the nodes, and gives every node and subgraph the subgraph it is in", async () => {
    const diagram = flowchartDiagram({
      nodes: [node("a", "square"), node("b", "square"), node("c", "square")],
      subgraphs: [
        subgraph("outer", "Outer", ["a", "inner"]),
        subgraph("inner", "Inner", ["b"]),
      ],
      edges: [edge("a", "b")],
    });
    const { graphModel } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect(graphModel.nodes.map((n) => [n.id, n.parent])).toEqual([
      ["a", "outer"],
      ["b", "inner"],
      ["c", null],
    ]);
    expect(graphModel.subgraphs).toEqual([
      {
        id: "outer",
        label: "Outer",
        parent: null,
        direction: null,
        style: null,
        className: null,
      },
      {
        id: "inner",
        label: "Inner",
        parent: "outer",
        direction: null,
        style: null,
        className: null,
      },
    ]);
  });

  it("turns line breaks in node, relation and subgraph labels into newlines", async () => {
    const diagram = flowchartDiagram({
      nodes: [node("a", "square", { text: "A<br/>two" }), node("b", "square")],
      subgraphs: [subgraph("box", "One<br>box", ["a"])],
      edges: [edge("a", "b", { text: "x<BR />y" })],
    });
    const { graphModel } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect(graphModel.nodes[0].label).toBe("A\ntwo");
    expect(graphModel.edges[0].label).toBe("x\ny");
    expect(graphModel.subgraphs[0].label).toBe("One\nbox");
  });
});

describe("a diagram without text", () => {
  it("parses without a diagram type or graph model, and without asking Mermaid", async () => {
    const mermaid = {
      prepare: async () => {
        throw new Error("No diagram type detected");
      },
    };
    expect(await parseDiagramSource("  \n", mermaid)).toEqual({
      type: null,
      graphModel: null,
      error: null,
    });
  });
});
