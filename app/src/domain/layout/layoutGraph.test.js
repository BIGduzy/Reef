import { describe, expect, it } from "vitest";
import { layOutInColumn } from "../../test/standInTala";
import { DIAGRAM_TYPES } from "../diagramTypes";
import { drawnSizes } from "../geometry/drawnGeometry";
import { loadMermaid, parse } from "../mermaid";
import {
  DEFAULT_ENGINES,
  layoutEngineFor,
  layoutEnginesOf,
  layOut,
  withPickedEngine,
} from "./index";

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

describe("the layout engines of a graph", () => {
  const editable = DIAGRAM_TYPES.filter((d) => d.isEditable);

  it.each(editable.map((d) => [d.type, d.starter]))(
    "all lay out a %s",
    async (type, starter) => {
      const { graphModel } = await parse(starter, await loadMermaid());
      const engines = layoutEnginesOf(graphModel);
      expect(engines.map((e) => e.name)).toEqual([
        ...(type === "Mindmap" ? ["radial", "tidy-tree"] : []),
        "dagre",
        "tala",
      ]);
      for (const engine of engines) {
        const picked = withPickedEngine(
          DEFAULT_ENGINES,
          graphModel,
          engine.name,
        );
        expect(layoutEngineFor(graphModel, picked)).toBe(engine);
        const { nodes, edges, edgeCurve } = await layOut(
          engine,
          graphModel,
          drawnSizes(graphModel),
          { run: async (graph) => layOutInColumn(graph) },
        );
        expect(nodes).toHaveLength(graphModel.nodes.length);
        expect(edges).toHaveLength(graphModel.edges.length);
        expect(edgeCurve).toBeTruthy();
      }
    },
  );

  const plain = { nodes: [] };
  const radial = { nodes: [], layoutStyle: "radial" };
  const tidy = { nodes: [], layoutStyle: "tidy-tree" };

  it("are Dagre, or the one a graph names, until the user picks another", () => {
    expect(layoutEngineFor(null, DEFAULT_ENGINES).name).toBe("dagre");
    expect(layoutEngineFor(plain, DEFAULT_ENGINES).name).toBe("dagre");
    expect(layoutEngineFor(radial, DEFAULT_ENGINES).name).toBe("radial");
    expect(layoutEngineFor(tidy, DEFAULT_ENGINES).name).toBe("tidy-tree");
  });

  it("are picked apart for graphs that name one and graphs that don't", () => {
    const tala = withPickedEngine(DEFAULT_ENGINES, plain, "tala");
    expect(tala).toEqual({ plain: "tala", styled: null });
    const both = withPickedEngine(tala, radial, "dagre");
    expect(both).toEqual({ plain: "tala", styled: "dagre" });
    // Picking the engine a graph names follows each graph's own again.
    expect(withPickedEngine(both, radial, "radial")).toEqual(tala);
  });

  it("are none when the graph can't be laid out with the preferred one", () => {
    const named = (name) => ({ plain: name, styled: name });
    expect(layoutEngineFor(plain, named("elk"))).toBe(null);
    expect(layoutEngineFor(plain, named("radial"))).toBe(null);
  });
});
