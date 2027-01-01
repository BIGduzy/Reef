import { describe, expect, it } from "vitest";
import { drawnRoutes, drawnSizes } from "../geometry/drawnGeometry";
import { sampleRoute } from "../geometry/routePath";
import { DagreAdapter } from "./DagreAdapter";
import { layOut } from "./layoutGraph";

/**
 * Deployment diagram with nested nodes, whose content and relations come from a seed
 *
 * @param {number} seed Seed of the random numbers
 * @param {string} direction Direction of the diagram
 * @returns {Object}
 */
function deployment(seed, direction) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const below = (n) => Math.floor(random() * n);
  const subgraphs = Array.from({ length: 2 + below(5) }, (_, i) => ({
    id: `s${i}`,
    label: `Node ${i}`,
    parent: i > 0 && random() < 0.6 ? `s${below(i)}` : null,
    direction: null,
    boundary: "Deployment_Node",
    technology: "Ubuntu",
    description: random() < 0.5 ? "Runs the shop" : null,
  }));
  const nodes = Array.from({ length: 3 + below(8) }, (_, i) => ({
    id: `n${i}`,
    label: "Container",
    type: "Container",
    description: random() < 0.5 ? "Does something for the shop" : null,
    parent: random() < 0.75 ? `s${below(subgraphs.length)}` : null,
  }));
  const edges = nodes.map((node, i) => ({
    id: `e${i}`,
    source: node.id,
    target: `n${below(nodes.length)}`,
    relation: "c4Relation",
    label: "Uses",
    technology: "HTTPS",
    step: null,
  }));
  return {
    direction,
    shapesInRow: 4,
    boundariesInRow: 2,
    keepsRelationsClear: true,
    nodes,
    subgraphs,
    edges,
  };
}

describe("boundaries of a C4 diagram", () => {
  it.each(["TB", "LR"])(
    "never overlap what isn't in them, flowing %s",
    async (direction) => {
      for (let seed = 1; seed <= 60; seed++) {
        const graph = deployment(seed * 7919, direction);
        const { nodes, subgraphs } = await layOut(
          DagreAdapter,
          graph,
          drawnSizes(graph),
        );
        const parentOf = new Map(
          [...graph.nodes, ...graph.subgraphs].map((i) => [i.id, i.parent]),
        );
        const isIn = (id, other) => {
          for (let at = parentOf.get(id); at; at = parentOf.get(at))
            if (at === other) return true;
          return false;
        };
        for (const a of subgraphs)
          for (const b of [...nodes, ...subgraphs]) {
            if (a.id === b.id || isIn(a.id, b.id) || isIn(b.id, a.id)) continue;
            const isApart =
              a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y;
            expect(isApart, `${a.id} and ${b.id} of seed ${seed}`).toBe(true);
          }
      }
    },
  );

  it("have room for their type and description below the title", async () => {
    const graph = deployment(1, "TB");
    const only = {
      ...graph,
      subgraphs: [
        { ...graph.subgraphs[0], description: "Runs the shop", parent: null },
      ],
      nodes: [{ ...graph.nodes[0], parent: "s0" }],
      edges: [],
    };
    const { nodes, subgraphs } = await layOut(
      DagreAdapter,
      only,
      drawnSizes(only),
    );
    expect(nodes[0].y - subgraphs[0].y).toBe(28 + 2 * 16 + 20);
  });
});

/**
 * Whether two boxes overlap
 *
 * @param {Object} a First box
 * @param {Object} b Second box
 * @returns {boolean}
 */
const overlap = (a, b) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

describe("relations of a C4 diagram", () => {
  it.each(["TB", "LR"])(
    "go around the elements they don't end at, flowing %s",
    async (direction) => {
      const hits = [];
      let routes = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const graph = deployment(seed * 104729, direction);
        const drawn = drawnRoutes(
          graph,
          await layOut(DagreAdapter, graph, drawnSizes(graph)),
        );
        for (const [i, { source, target }] of graph.edges.entries()) {
          if (source === target) continue;
          routes += 1;
          const line = sampleRoute(drawn.edges[i].points, drawn.edgeCurve, 200);
          const hit = drawn.nodes.find(
            (n) =>
              n.id !== source &&
              n.id !== target &&
              line.some((p) => overlap(n, { ...p, width: 0, height: 0 })),
          );
          if (hit) hits.push(`${seed}: ${source} to ${target} hits ${hit.id}`);
        }
      }
      expect(routes).toBeGreaterThan(300);
      expect(hits).toEqual([]);
    },
  );

  it("go around the elements between them and a boundary", async () => {
    const graph = {
      ...deployment(1, "TB"),
      subgraphs: [
        { id: "far", label: "Far", parent: null, boundary: "Boundary" },
      ],
      nodes: ["a", "b", "c"].map((id) => ({
        id,
        label: id,
        type: "System",
        parent: id === "c" ? "far" : null,
      })),
      edges: [
        ["a", "b"],
        ["b", "far"],
        ["a", "far"],
      ].map(([source, target]) => ({
        id: `${source}-${target}`,
        source,
        target,
        relation: "c4Relation",
        label: "Uses",
        step: null,
      })),
    };
    const drawn = drawnRoutes(
      graph,
      await layOut(DagreAdapter, graph, drawnSizes(graph)),
    );
    const b = drawn.nodes[1];
    const route = drawn.edges[2];
    const line = sampleRoute(route.points, drawn.edgeCurve, 200);
    expect(line.some((p) => overlap(b, { ...p, width: 0, height: 0 }))).toBe(
      false,
    );
    const label = {
      x: route.labelPos.x - 16,
      y: route.labelPos.y - 9,
      width: 32,
      height: 18,
    };
    expect(drawn.nodes.some((n) => overlap(n, label))).toBe(false);
  });

  it("are inside the boundary both ends are in, with their label", async () => {
    const graph = {
      ...deployment(1, "TB"),
      subgraphs: [{ id: "s", label: "S", parent: null, boundary: "Boundary" }],
      nodes: ["a", "b"].map((id) => ({
        id,
        label: id,
        type: "System",
        parent: "s",
      })),
      edges: [
        {
          id: "e",
          source: "a",
          target: "b",
          relation: "c4Relation",
          label:
            "Has a label that is a lot wider\nthan the elements it is between, by far",
          step: null,
        },
      ],
    };
    const sizes = drawnSizes(graph);
    const { subgraphs, edges } = await layOut(DagreAdapter, graph, sizes);
    const { width } = sizes.labels.get("e");
    expect(edges[0].labelPos.x - width / 2).toBeGreaterThan(subgraphs[0].x);
    expect(edges[0].labelPos.x + width / 2).toBeLessThan(
      subgraphs[0].x + subgraphs[0].width,
    );
  });
});

describe("labels of relations", () => {
  it.each(["TB", "LR"])(
    "cover no elements or titles, and hardly ever another relation, flowing %s",
    async (direction) => {
      const covering = [];
      let labels = 0;
      let onLines = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const graph = deployment(seed * 104729, direction);
        const sizes = drawnSizes(graph);
        const drawn = drawnRoutes(
          graph,
          await layOut(DagreAdapter, graph, sizes),
        );
        const titles = drawn.subgraphs.map(({ x, y }) => ({
          x: x + 12,
          y: y + 6,
          width: 40,
          height: 18,
        }));
        for (const [i, { id, source, target }] of graph.edges.entries()) {
          const { labelPos } = drawn.edges[i];
          const { width, height } = sizes.labels.get(id);
          const box = {
            x: labelPos.x - width / 2,
            y: labelPos.y - height / 2,
            width,
            height,
          };
          labels += 1;
          if ([...drawn.nodes, ...titles].some((other) => overlap(box, other)))
            covering.push(`${seed}: ${id}`);
          const isOnLine = graph.edges.some(
            (other, j) =>
              !(other.source === source && other.target === target) &&
              sampleRoute(drawn.edges[j].points, drawn.edgeCurve, 100).some(
                (p) => overlap(box, { ...p, width: 0, height: 0 }),
              ),
          );
          if (isOnLine) onLines += 1;
        }
      }
      expect(covering).toEqual([]);
      expect(onLines / labels).toBeLessThan(0.03);
    },
  );
});

it.each(["TB", "LR", "RL"])(
  "keeps a relation of an element to itself inside its boundary, flowing %s",
  async (direction) => {
    const graph = {
      ...deployment(1, direction),
      subgraphs: [{ id: "s", label: "S", parent: null, boundary: "Boundary" }],
      nodes: [{ id: "a", label: "A", type: "System", parent: "s" }],
      edges: [
        {
          id: "e",
          source: "a",
          target: "a",
          relation: "c4Relation",
          label: "Refreshes everything in itself",
          step: null,
        },
      ],
    };
    const sizes = drawnSizes(graph);
    const { nodes, subgraphs, edges, edgeCurve } = await layOut(
      DagreAdapter,
      graph,
      sizes,
    );
    const [{ x, y, width, height }] = subgraphs;
    for (const p of sampleRoute(edges[0].points, edgeCurve, 100)) {
      expect(p.x > x && p.x < x + width).toBe(true);
      expect(p.y > y && p.y < y + height).toBe(true);
    }
    const label = sizes.labels.get("e");
    const { labelPos } = edges[0];
    const labelBox = {
      x: labelPos.x - label.width / 2,
      y: labelPos.y - label.height / 2,
      ...label,
    };
    expect(overlap(labelBox, nodes[0])).toBe(false);
    expect(labelBox.x + label.width).toBeLessThan(x + width);
    expect(labelBox.y + label.height).toBeLessThan(y + height);
  },
);

it("puts boundaries without relations below the rest when the diagram would get very wide", async () => {
  const isStacked = async (chain, count) => {
    const ids = Array.from({ length: chain }, (_, i) => `a${i}`);
    const graph = {
      ...deployment(1, "TB"),
      subgraphs: ["s", "t"].map((id) => ({
        id,
        label: id,
        parent: null,
        boundary: "Boundary",
      })),
      nodes: [
        ...ids.map((id) => ({ id, parent: null })),
        ...Array.from({ length: count }, (_, i) => ({
          id: `n${i}`,
          parent: i % 2 ? "s" : "t",
        })),
      ].map((n) => ({ ...n, label: "System", type: "System" })),
      edges: ids.slice(1).map((id, i) => ({
        id: `e${i}`,
        source: ids[i],
        target: id,
        relation: "c4Relation",
        label: "Uses",
        step: null,
      })),
    };
    const { nodes, subgraphs } = await layOut(
      DagreAdapter,
      graph,
      drawnSizes(graph),
    );
    const last = nodes[chain - 1];
    return subgraphs.every((s) => s.y > last.y + last.height);
  };
  expect(await isStacked(5, 2)).toBe(false);
  expect(await isStacked(2, 8)).toBe(true);
});

it("puts elements without relations in rows of four, or as many as the diagram sets", async () => {
  const graph = {
    ...deployment(1, "TB"),
    subgraphs: [],
    edges: [],
    nodes: Array.from({ length: 10 }, (_, i) => ({
      id: `n${i}`,
      label: "System",
      type: "System",
      parent: null,
    })),
  };
  const rows = async (model) => {
    const { nodes } = await layOut(DagreAdapter, model, drawnSizes(model));
    return [...Map.groupBy(nodes, (n) => n.y).values()].map((r) => r.length);
  };
  expect(await rows(graph)).toEqual([4, 4, 2]);
  expect(await rows({ ...graph, shapesInRow: 5 })).toEqual([5, 5]);
});
