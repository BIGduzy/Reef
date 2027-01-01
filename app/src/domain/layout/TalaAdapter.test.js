// @vitest-environment node
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILT_TALA } from "../../../program/builtTala.js";
import { runTala } from "../../../server/layoutApi.js";
import { layOutInColumn } from "../../test/standInTala";
import { drawnSizes } from "../geometry/drawnGeometry";
import { layOut } from "./layoutGraph";
import { TalaAdapter } from "./TalaAdapter";

const node = (id, type = "Process", parent = null) => ({
  id,
  label: id,
  type,
  role: "Process",
  parent,
});
const edge = (source, target, more) => ({
  id: `${source}-${target}`,
  source,
  target,
  relation: "arrow",
  label: null,
  ...more,
});
const GRAPH = {
  direction: "LR",
  nodes: [node("A"), node("B", "Decision"), node("C", "Process", "box")],
  edges: [edge("A", "B", { label: "yes" }), edge("B", "C")],
  subgraphs: [{ id: "box", label: "Box", parent: null, direction: "TB" }],
  classDefs: [],
};

/**
 * Lays a graph out with the stand-in, and gives what TALA was asked and the positioned model
 *
 * @param {Object} graph Graph model
 * @returns {Promise<{asked: Object, positioned: Object}>}
 */
async function laidOut(graph) {
  let asked;
  const positioned = await layOut(TalaAdapter, graph, drawnSizes(graph), {
    run: async (request) => layOutInColumn((asked = request)),
  });
  return { asked, positioned };
}

describe("the graph TALA lays out", () => {
  it("has every node at its size, its subgraph and the outline it is drawn with", async () => {
    const { asked } = await laidOut(GRAPH);
    const sizes = drawnSizes(GRAPH).nodes;
    expect(asked.direction).toBe("right");
    expect(asked.nodes).toEqual([
      { id: "A", parent: undefined, shape: undefined, ...sizes.get("A") },
      { id: "B", parent: undefined, shape: "diamond", ...sizes.get("B") },
      { id: "C", parent: "box", shape: undefined, ...sizes.get("C") },
    ]);
  });

  it("only has room for the labels that are written", async () => {
    const { asked } = await laidOut(GRAPH);
    expect(asked.edges[0].label.width).toBeGreaterThan(0);
    expect(asked.edges[1].label).toBe(undefined);
  });

  it("gives a subgraph its own direction only when no relation crosses into it", async () => {
    expect((await laidOut(GRAPH)).asked.groups[0].direction).toBe(undefined);
    const apart = { ...GRAPH, edges: [GRAPH.edges[0]] };
    expect((await laidOut(apart)).asked.groups[0].direction).toBe("down");
  });

  it("has the title of every subgraph, and room for it in one without content", async () => {
    const zone = { id: "zone", label: "Zone", parent: null, direction: null };
    const details = { boundary: "Boundary", description: "Where it runs" };
    const graph = {
      ...GRAPH,
      subgraphs: [...GRAPH.subgraphs, zone, { ...zone, ...details, id: "c4" }],
    };
    const { titles } = drawnSizes(graph);
    const { groups } = (await laidOut(graph)).asked;
    expect(groups.map((g) => g.title)).toEqual([...titles.values()]);
    expect(groups[1].height).toBe(56);
    expect(groups[2].height).toBeGreaterThan(titles.get("c4").height);
  });

  it("flows a relation that names its target first the other way, and gives its line back in order", async () => {
    const graph = { ...GRAPH, edges: [edge("A", "B", { markerFirst: true })] };
    const { asked, positioned } = await laidOut(graph);
    expect(asked.edges[0]).toMatchObject({ source: "B", target: "A" });
    const [first, last] = positioned.edges[0].points;
    expect(first.y).toBeLessThan(last.y);
  });
});

describe("the positioned model of a TALA layout", () => {
  it("has a box for every node and subgraph, and lines with right angles", async () => {
    const { positioned } = await laidOut(GRAPH);
    expect(positioned.nodes.map((n) => n.id)).toEqual(["A", "B", "C"]);
    expect(positioned.subgraphs.map((s) => s.id)).toEqual(["box"]);
    expect(positioned.edgeCurve).toBe("orthogonal");
  });
});

// Only runs where the program is built, see npm run build:tala.
describe.skipIf(!existsSync(BUILT_TALA))("the reef-tala program", () => {
  it("lays a graph model out, with nodes in their subgraphs and only right angles", async () => {
    const { nodes, subgraphs, edges } = await layOut(
      TalaAdapter,
      GRAPH,
      drawnSizes(GRAPH),
      { run: async (graph) => JSON.parse(await runTala(BUILT_TALA, graph)) },
    );
    const [box] = subgraphs;
    const inside = nodes[2];
    expect(inside.x).toBeGreaterThan(box.x);
    expect(inside.x + inside.width).toBeLessThan(box.x + box.width);
    expect(nodes[0].x + nodes[0].width).toBeLessThan(nodes[1].x);
    expect(edges[0].labelPos).toBeTruthy();
    for (const { points } of edges)
      for (let i = 1; i < points.length; i++)
        expect(
          Math.min(
            Math.abs(points[i].x - points[i - 1].x),
            Math.abs(points[i].y - points[i - 1].y),
          ),
        ).toBeLessThan(0.01);
  });
});
