import { describe, expect, it } from "vitest";
import { layOutInColumn } from "../../test/standInTala";
import { DIAGRAM_TYPES } from "../diagramTypes";
import { drawnSizes } from "../geometry/drawnGeometry";
import { loadMermaid, parse } from "../mermaid";
import { layoutEngineFor, layOut, ownLayoutOf } from "./index";

/**
 * Lays a graph model out with an engine that only notes the graph it gets
 *
 * @param {Object} graphModel Graph model
 * @returns {Promise<{asked: Object, positioned: Object}>}
 */
async function noted(graphModel) {
  let asked;
  const engine = {
    layout(graph) {
      asked = graph;
      const route = [
        { x: 0, y: 0 },
        { x: 9, y: 9 },
      ];
      return { edges: graph.edges.map(({ id }) => ({ id, points: route })) };
    },
  };
  const positioned = await layOut(engine, graphModel, drawnSizes(graphModel));
  return { asked, positioned };
}

const node = (id, parent) => ({ id, label: id, type: "Process", parent });
const edge = (source, target, more) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label: null,
  ...more,
});

describe("the graph an engine lays out", () => {
  const graph = {
    c4Kind: "C4Container",
    direction: "TD",
    keepsRelationsClear: true,
    nodes: [node("a"), { ...node("b", "box"), type: "Decision" }],
    subgraphs: [
      { id: "box", label: "Box", parent: null, direction: "LR" },
      {
        id: "zone",
        label: "Zone",
        parent: null,
        direction: null,
        boundary: "Boundary",
        description: "Where it runs",
      },
    ],
    edges: [edge("a", "b", { markerFirst: true, label: "uses" })],
  };

  it("holds sizes and how it wants to be laid out, and nothing of the diagram it is from", async () => {
    const { asked } = await noted(graph);
    const sizes = drawnSizes(graph);
    expect(asked).toEqual({
      direction: "TB",
      keepsRelationsClear: true,
      nodes: [
        { id: "a", parent: null, shape: undefined, ...sizes.nodes.get("a") },
        { id: "b", parent: "box", shape: "diamond", ...sizes.nodes.get("b") },
      ],
      subgraphs: [
        // A relation crosses into the box, so it can't follow its own direction.
        {
          id: "box",
          parent: null,
          direction: undefined,
          title: sizes.titles.get("box"),
        },
        {
          id: "zone",
          parent: null,
          direction: undefined,
          title: sizes.titles.get("zone"),
        },
      ],
      edges: [
        { id: "a-b", source: "b", target: "a", label: sizes.labels.get("a-b") },
      ],
    });
  });

  it("has room for the lines below a title", () => {
    const { titles } = drawnSizes(graph);
    expect(titles.get("box").height).toBe(28);
    expect(titles.get("zone").height).toBeGreaterThan(28);
  });

  it("gets the route of a relation that flows from its target back in order", async () => {
    const { positioned } = await noted(graph);
    expect(positioned.edges[0].points[0]).toEqual({ x: 9, y: 9 });
    const forward = { ...graph, edges: [edge("a", "b")] };
    const { positioned: plain } = await noted(forward);
    expect(plain.edges[0].points[0]).toEqual({ x: 0, y: 0 });
  });
});

describe("the layout engine of a graph", () => {
  const editable = DIAGRAM_TYPES.filter((d) => d.isEditable);

  it.each(editable.map((d) => [d.type, d.starter]))(
    "is the one the user prefers for a %s, unless the graph asks for one",
    async (type, starter) => {
      const { graphModel } = await parse(starter, await loadMermaid());
      const own = ownLayoutOf(graphModel);
      expect(own?.label).toBe(type === "Mindmap" ? "Mindmap" : undefined);
      for (const name of ["dagre", "tala"]) {
        const engine = layoutEngineFor(graphModel, name);
        expect(engine.name).toBe(own ? own.name : name);
        const { nodes, edgeCurve } = await layOut(
          engine,
          graphModel,
          drawnSizes(graphModel),
          { run: async (graph) => layOutInColumn(graph) },
        );
        expect(nodes).toHaveLength(graphModel.nodes.length);
        expect(edgeCurve).toBeTruthy();
      }
    },
  );

  it("is none when there is no engine by the name", () => {
    expect(layoutEngineFor({}, "elk")).toBe(null);
    expect(layoutEngineFor(null, "dagre").name).toBe("dagre");
  });
});
