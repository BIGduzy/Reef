// @vitest-environment node
import { describe, expect, it } from "vitest";
import { serializeFlowchart } from "./serializeFlowchart";

const node = (id, label, type, extra = {}) => ({
  id,
  label,
  type,
  role: null,
  style: null,
  className: null,
  ...extra,
});
const edge = (source, target, label = null) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label,
});

describe("serializeFlowchart", () => {
  it("writes classDefs, nodes and relations as sections in a fixed style", () => {
    const graph = {
      classDefs: [
        {
          name: "warm",
          style: { fill: "#ffe0b2", stroke: "#995200", color: "#3a2410" },
        },
      ],
      nodes: [
        node("Start", "Start", "Terminator"),
        node("Check", "Check", "Decision", { className: "warm" }),
        node("Done", "Done", "Terminator"),
      ],
      edges: [edge("Start", "Check"), edge("Check", "Done", "yes")],
    };
    expect(serializeFlowchart(graph)).toBe(`flowchart TD
    classDef warm fill:#ffe0b2,stroke:#995200,color:#3a2410

    Start([Start])
    Check{Check}:::warm
    Done([Done])

    Start --> Check
    Check -->|yes| Done
`);
  });

  it("skips an empty section instead of leaving a blank gap for it", () => {
    const graph = {
      classDefs: [],
      nodes: [node("Start", "Start", "Terminator")],
      edges: [],
    };
    expect(serializeFlowchart(graph)).toBe(
      "flowchart TD\n    Start([Start])\n",
    );
  });
});

describe("subgraphs and line breaks", () => {
  it("writes each subgraph with its nodes and nested subgraphs indented below it", () => {
    const graph = {
      classDefs: [],
      subgraphs: [
        { id: "outer", label: "Outer box", parent: null },
        { id: "inner", label: "inner", parent: "outer" },
      ],
      nodes: [
        node("a", "A", "Process", { parent: "outer" }),
        node("b", "B", "Process", { parent: "inner" }),
        node("c", "C", "Process"),
      ],
      edges: [edge("a", "b")],
    };
    expect(serializeFlowchart(graph)).toBe(`flowchart TD
    c[C]
    subgraph outer [Outer box]
        a[A]
        subgraph inner
            b[B]
        end
    end

    a --> b
`);
  });

  it("writes newlines in labels as line breaks", () => {
    const graph = {
      classDefs: [],
      subgraphs: [{ id: "box", label: "One\nbox", parent: null }],
      nodes: [node("a", "A\ntwo", "Process", { parent: "box" })],
      edges: [edge("a", "a", "x\ny")],
    };
    const text = serializeFlowchart(graph);
    expect(text).toContain("subgraph box [One<br/>box]");
    expect(text).toContain("a[A<br/>two]");
    expect(text).toContain("a -->|x<br/>y| a");
  });
});

describe("node types", () => {
  it("writes every node type with the brackets Mermaid has for it", () => {
    const written = {
      Process: "s[S]",
      Decision: "s{S}",
      Terminator: "s([S])",
      PredefinedProcess: "s[[S]]",
      StoredData: "s[(S)]",
      Data: "s[/S/]",
      Preparation: "s{{S}}",
      ManualOperation: "s[/S\\]",
      Connector: "s((S))",
      Reserved0: "s(S)",
      Reserved1: "s[\\S\\]",
      Reserved2: "s[\\S/]",
      Reserved3: "s>S]",
      Reserved4: "s(((S)))",
    };
    for (const [type, text] of Object.entries(written)) {
      const graph = {
        classDefs: [],
        subgraphs: [],
        nodes: [node("s", "S", type)],
        edges: [],
      };
      expect(serializeFlowchart(graph)).toContain(`    ${text}\n`);
    }
  });
});

describe("keeping what the graph model doesn't hold", () => {
  const graph = {
    classDefs: [{ name: "hot", style: { fill: "#f00" } }],
    subgraphs: [],
    nodes: [node("a", "A", "Process"), node("b", "B", "Decision")],
    edges: [edge("a", "b")],
  };
  const previous = [
    "---",
    "title: Example",
    "---",
    "%% What does this show?",
    "flowchart LR",
    "    %% The hot class",
    "    classDef hot fill:#f00",
    "    %% About b",
    "    b{B}",
    "    a[A] --> b",
    "    %% Gone with c",
    "    c[C]",
    "%% Notes at the end",
    "",
  ].join("\n");

  it("keeps the front matter, the header and each comment above its item", () => {
    expect(serializeFlowchart(graph, previous)).toBe(
      [
        "---",
        "title: Example",
        "---",
        "%% What does this show?",
        "flowchart LR",
        "    %% The hot class",
        "    classDef hot fill:#f00",
        "",
        "    a[A]",
        "    %% About b",
        "    b{B}",
        "",
        "    a --> b",
        "    %% Gone with c",
        "%% Notes at the end",
        "",
      ].join("\n"),
    );
  });

  it("writes a plain header when there is no text before", () => {
    expect(serializeFlowchart(graph).startsWith("flowchart TD\n")).toBe(true);
  });
});

describe("empty labels", () => {
  it("writes an empty or blank label as a quoted space, which Mermaid accepts", () => {
    const graph = {
      classDefs: [],
      subgraphs: [{ id: "box", label: "", parent: null }],
      nodes: [
        node("a", "", "Process", { parent: "box" }),
        node("b", "   ", "Decision"),
      ],
      edges: [],
    };
    const text = serializeFlowchart(graph);
    expect(text).toContain('subgraph box [" "]');
    expect(text).toContain('a[" "]');
    expect(text).toContain('b{" "}');
  });
});
