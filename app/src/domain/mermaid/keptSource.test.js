// @vitest-environment node
import { describe, expect, it } from "vitest";
import { keptSource, statementKey } from "./keptSource";

describe("what a statement declares", () => {
  it("knows relations by their ends, also with labels and inline nodes", () => {
    expect(statementKey("    A --> B")).toBe("edge:A->B");
    expect(statementKey("    A[Alpha] --> B{Beta?}")).toBe("edge:A->B");
    expect(statementKey("    A([Go]) -->|yes| B")).toBe("edge:A->B");
    expect(statementKey("    A -.-> B")).toBe("edge:A->B");
    expect(statementKey("    A ==> B")).toBe("edge:A->B");
    expect(statementKey("    A --- B")).toBe("edge:A->B");
  });

  it("knows nodes, subgraphs and classes by their id or name", () => {
    expect(statementKey("    A[Text -- with dashes]")).toBe("node:A");
    expect(statementKey("    A>Flag]")).toBe("node:A");
    expect(statementKey("    subgraph S [Title]")).toBe("subgraph:S");
    expect(statementKey("    classDef hot fill:#f00")).toBe("classDef:hot");
    expect(statementKey("    class A,B hot")).toBe("node:A");
    expect(statementKey("    style A fill:#f00")).toBe("node:A");
    expect(statementKey("    end")).toBe(null);
  });
});

describe("the parts of the text the graph doesn't hold", () => {
  it("keeps what comes before the header, the header, and each comment with its statement", () => {
    const kept = keptSource(
      [
        "---",
        "title: T",
        "---",
        "%% Question",
        "flowchart LR",
        "    %% About the box",
        "    subgraph S",
        "    %% Inside, before end",
        "    end",
        "    A --> B",
        "%% At the end",
      ].join("\n"),
    );
    expect(kept.before).toEqual(["---", "title: T", "---", "%% Question"]);
    expect(kept.header).toBe("flowchart LR");
    expect(kept.comments).toEqual([
      { lines: ["    %% About the box"], key: "subgraph:S" },
      { lines: ["    %% Inside, before end"], key: "edge:A->B" },
    ]);
    expect(kept.after).toEqual(["%% At the end"]);
  });
});
