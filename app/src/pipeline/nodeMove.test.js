// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DagreAdapter } from "../domain/layout/DagreAdapter";
import { drawnSizes } from "../domain/geometry/drawnGeometry";
import { layoutNodeMoves } from "./nodeMove";

const node = (id, parent = null) => ({
  id,
  label: id,
  type: "Process",
  role: "Process",
  parent,
  style: null,
  className: null,
});

describe("layoutNodeMoves", () => {
  it("lays out where the node is now first, then every move, each with the node in it", async () => {
    const graph = {
      nodes: [node("A"), node("B"), node("C", "box")],
      edges: [
        { id: "e1", source: "A", target: "B", relation: "arrow", label: null },
      ],
      subgraphs: [{ id: "box", label: "Box", parent: null }],
      classDefs: [],
    };
    const positioned = DagreAdapter.layout(graph, drawnSizes(graph));
    const layouts = await layoutNodeMoves({
      type: "Flowchart",
      graph,
      positioned,
      nodeId: "B",
    });
    expect(layouts[0]).toMatchObject({ command: null, graph, positioned });
    expect(layouts.map((l) => l.command?.parent ?? null)).toContain("box");
    for (const layout of layouts)
      expect(layout.positioned.nodes.some((n) => n.id === "B")).toBe(true);
    const intoBox = layouts.find((l) => l.command?.parent === "box");
    const box = intoBox.positioned.subgraphs.find((s) => s.id === "box");
    const placed = intoBox.positioned.nodes.find((n) => n.id === "B");
    expect(placed.x).toBeGreaterThanOrEqual(box.x);
    expect(placed.x + placed.width).toBeLessThanOrEqual(box.x + box.width);
  });
});
