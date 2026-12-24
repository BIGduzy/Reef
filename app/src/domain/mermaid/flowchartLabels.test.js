// Flowchart labels with text Mermaid reads as syntax, written and read back with Mermaid's parser.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const SOURCE = `flowchart TD
    A[Start] -->|go| B[Next]
    subgraph G [Group]
    B
    end
`;

const LABELS = [
  "Edit (see flows/edit.mmd)",
  "/flows/edit",
  "flows/",
  "\\flows",
  "flows\\",
  'Say "hi"',
  "#quot; and #35;",
  "a(b)\nc",
];

describe("Flowchart labels", () => {
  it.each(LABELS)("read back the same as %j", async (label) => {
    const { graphModel } = await parse(SOURCE, mermaid);
    const graph = {
      ...graphModel,
      nodes: graphModel.nodes.map((n) => (n.id === "A" ? { ...n, label } : n)),
      edges: graphModel.edges.map((e) => ({ ...e, label })),
      subgraphs: graphModel.subgraphs.map((s) => ({ ...s, label })),
    };
    const text = serialize("Flowchart", graph, SOURCE);
    const again = await parse(text, mermaid);
    expect(again.error).toBe(null);
    expect(again.graphModel.nodes.find((n) => n.id === "A").label).toBe(label);
    expect(again.graphModel.edges[0].label).toBe(label);
    expect(again.graphModel.subgraphs[0].label).toBe(label);
  });

  it("keep plain labels unquoted", () => {
    const graph = {
      nodes: [
        {
          id: "A",
          label: "see flows/edit.mmd",
          type: "Process",
          parent: null,
        },
      ],
      edges: [],
      subgraphs: [],
      classDefs: [],
    };
    expect(serialize("Flowchart", graph)).toContain("A[see flows/edit.mmd]");
  });
});
