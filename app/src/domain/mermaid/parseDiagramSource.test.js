// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseDiagramSource } from "./parseDiagramSource";

// Stand-ins for the loaded Mermaid instance. One returns the given diagram for any text and the
// other one's parser throws.
const mermaidReturning = (diagram) => ({
  mermaidAPI: { getDiagramFromText: async () => diagram },
});
const mermaidThrowing = (message) => ({
  mermaidAPI: {
    getDiagramFromText: async () => {
      throw new Error(message);
    },
  },
});

// A flowchart diagram in the shape Mermaid returns it, with its db's getData() and getClasses().
function flowchartDiagram({ nodes, edges, classes = [] }) {
  return {
    type: "flowchart-v2",
    db: {
      getData: () => ({ nodes, edges }),
      getClasses: () => new Map(classes),
    },
  };
}
const node = (id, shape, extra = {}) => ({
  id,
  label: id,
  shape,
  cssClasses: "default",
  ...extra,
});
const edge = (start, end, extra = {}) => ({
  id: `L_${start}_${end}_0`,
  start,
  end,
  arrowTypeStart: "none",
  arrowTypeEnd: "arrow_point",
  label: "",
  ...extra,
});

describe("reading a flowchart", () => {
  it("gives each node its role: decisions decide, terminators start or end by their relations, the rest are steps", async () => {
    const diagram = flowchartDiagram({
      nodes: [
        node("Start", "stadium"),
        node("Step", "squareRect"),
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
      nodes: [node("A", "squareRect"), node("B", "squareRect")],
      edges: [
        edge("A", "B", { label: "go" }),
        edge("A", "B", { arrowTypeEnd: "none" }),
        edge("A", "B", { pattern: "dotted" }),
        edge("A", "B", { thickness: "thick" }),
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
        node("A", "squareRect", {
          cssClasses: "default Warn",
          cssCompiledStyles: ["fill:#ffcc00", "color:#000000"],
        }),
      ],
      edges: [],
      classes: [
        ["Warn", { styles: ["fill:#ffcc00", "color:#000000"] }],
        ["Unused", { styles: ["fill:#dbe9ff"] }],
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
  it("a Class diagram's relation drawn on its start side is turned round to point at its target", async () => {
    const diagram = {
      type: "classDiagram",
      db: {
        getData: () => ({
          nodes: [node("Animal", "classBox"), node("Dog", "classBox")],
          edges: [
            edge("Animal", "Dog", {
              arrowTypeStart: "extension",
              arrowTypeEnd: "none",
            }),
          ],
        }),
      },
    };
    const { type, graphModel } = await parseDiagramSource(
      "text",
      mermaidReturning(diagram),
    );
    expect(type).toBe("Class");
    expect(graphModel.edges[0]).toMatchObject({
      source: "Dog",
      target: "Animal",
      relation: "inheritance",
    });
    expect(graphModel.classDefs).toEqual([]);
  });

  it("a type without a graph is validated and named, with no graph", async () => {
    const result = await parseDiagramSource(
      "text",
      mermaidReturning({ type: "pie", db: {} }),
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

  it("drops the list of expected tokens from the message", async () => {
    const message =
      "Parse error on line 2:\n...A -->\n------^\nExpecting 'LINK', 'EDGE_TEXT', got 'EOF'";
    const { error } = await parseDiagramSource(
      "text",
      mermaidThrowing(message),
    );
    expect(error).toBe("Parse error on line 2:\n...A -->\n------^");
  });
});

describe("subgraphs and line breaks", () => {
  it("lists subgraphs apart from the nodes, and gives every node and subgraph the subgraph it is in", async () => {
    const diagram = flowchartDiagram({
      nodes: [
        { id: "outer", label: "Outer", shape: "rect", isGroup: true },
        {
          id: "inner",
          label: "Inner",
          shape: "rect",
          isGroup: true,
          parentId: "outer",
        },
        node("a", "squareRect", { parentId: "outer" }),
        node("b", "squareRect", { parentId: "inner" }),
        node("c", "squareRect"),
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
      { id: "outer", label: "Outer", parent: null },
      { id: "inner", label: "Inner", parent: "outer" },
    ]);
  });

  it("turns line breaks in node, relation and subgraph labels into newlines", async () => {
    const diagram = flowchartDiagram({
      nodes: [
        { id: "box", label: "One<br>box", shape: "rect", isGroup: true },
        node("a", "squareRect", { label: "A<br/>two", parentId: "box" }),
        node("b", "squareRect"),
      ],
      edges: [edge("a", "b", { label: "x<BR />y" })],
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
