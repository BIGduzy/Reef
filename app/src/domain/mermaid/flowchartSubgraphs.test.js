// Flowcharts with subgraphs read with Mermaid's parser and written back.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMermaid, parse, serialize } from "./index";

let mermaid;
beforeAll(async () => {
  mermaid = await loadMermaid();
});

const read = async (source) => {
  const result = await parse(source, mermaid);
  expect(result.error).toBe(null);
  return result.graphModel;
};

const SOURCE = `flowchart TB
    classDef warm fill:#f96
    c1-->a2
    subgraph one [One title]
    direction LR
    a1-->a2
    end
    subgraph two
    b1-->b2
    subgraph inner
    x1
    end
    end
    subgraph empty [Nothing here]
    end
    one --> two
    c1 --> inner
    style one fill:#eef
    style c1 fill:#ffd,stroke:#990
    class two warm
`;

describe("subgraphs of a flowchart", () => {
  it("are read with their title, nesting, direction, own style and class", async () => {
    const graph = await read(SOURCE);
    const subgraph = (id) => graph.subgraphs.find((s) => s.id === id);
    expect(subgraph("one")).toMatchObject({
      label: "One title",
      parent: null,
      direction: "LR",
      style: { fill: "#eef" },
      className: null,
    });
    expect(subgraph("two")).toMatchObject({ className: "warm", style: null });
    expect(subgraph("inner").parent).toBe("two");
    expect(subgraph("empty").label).toBe("Nothing here");
    expect(graph.nodes.find((n) => n.id === "c1").ownStyle).toEqual({
      fill: "#ffd",
      stroke: "#990",
    });
    expect(graph.edges.map((e) => `${e.source}>${e.target}`)).toContain(
      "one>two",
    );
  });

  it("are written back with all of that, and read back the same", async () => {
    const graph = await read(SOURCE);
    const text = serialize("Flowchart", graph, SOURCE);
    expect(text).toContain("direction LR");
    expect(text).toContain("style one fill:#eef");
    expect(text).toContain("style c1 fill:#ffd,stroke:#990");
    expect(text).toContain("class two warm");
    const again = await read(text);
    const byId = (items) => items.toSorted((a, b) => a.id.localeCompare(b.id));
    expect(byId(again.subgraphs)).toEqual(byId(graph.subgraphs));
    expect(byId(again.nodes)).toEqual(byId(graph.nodes));
    expect(again.edges.map((e) => `${e.source}>${e.target}`)).toEqual(
      graph.edges.map((e) => `${e.source}>${e.target}`),
    );
    expect(serialize("Flowchart", again, text)).toBe(text);
  });
});
