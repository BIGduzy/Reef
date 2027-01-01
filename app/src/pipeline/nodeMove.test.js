// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINES, layoutEngineFor, layOut } from "../domain/layout";
import { dropLanding } from "../domain/geometry/navigation";
import { drawnSizes } from "../domain/geometry/drawnGeometry";
import { diagramEditing } from "../editing/diagramEditing";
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
    const positioned = await layOut(
      layoutEngineFor(graph, DEFAULT_ENGINES),
      graph,
      drawnSizes(graph),
    );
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

describe("dragging a branch of a mindmap", () => {
  const idea = (id) => ({
    id,
    label: id,
    type: "Plain",
    role: null,
    parent: null,
    style: null,
    className: null,
  });
  const branch = (source, target) => ({
    id: `B_${source}_${target}`,
    source,
    target,
    relation: "branch",
    label: null,
  });
  const graph = {
    nodes: ["root", "A", "A1", "B", "B1", "C"].map(idea),
    edges: [
      branch("root", "A"),
      branch("A", "A1"),
      branch("root", "B"),
      branch("B", "B1"),
      branch("root", "C"),
    ],
    subgraphs: [],
    classDefs: [],
    layoutStyle: "radial",
  };

  it("lands the branch where it is dropped, among every place it can go", async () => {
    const positioned = await layOut(
      layoutEngineFor(graph, DEFAULT_ENGINES),
      graph,
      drawnSizes(graph),
    );
    const layouts = await layoutNodeMoves({
      type: "Mindmap",
      graph,
      positioned,
      nodeId: "A1",
    });
    // Every move under another idea is laid out, besides where A1 is now.
    expect(layouts.length).toBeGreaterThan(5);
    // Dropped where the layout of the move under B puts A1, it lands there.
    const underB = layouts.find(
      (l) => l.command?.parent === "B" && l.command.index === 1,
    );
    const box = underB.positioned.nodes.find((n) => n.id === "A1");
    const pointer = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const index = dropLanding(layouts, "A1", pointer, pointer, []);
    expect(layouts[index].command).toEqual(underB.command);
    expect(
      layouts[index].graph.edges.find((e) => e.target === "A1").source,
    ).toBe("B");
  });

  it("lands the branch under the idea it is dropped onto, wherever that layout puts it", async () => {
    const positioned = await layOut(
      layoutEngineFor(graph, DEFAULT_ENGINES),
      graph,
      drawnSizes(graph),
    );
    const layouts = await layoutNodeMoves({
      type: "Mindmap",
      graph,
      positioned,
      nodeId: "A1",
    });
    const { boxes, placeOf } = diagramEditing("Mindmap").dropTargets(
      graph,
      positioned,
      "A1",
    );
    for (const target of ["C", "B1", "root", "A"]) {
      const box = positioned.nodes.find((n) => n.id === target);
      const pointer = { x: box.x + 4, y: box.y + box.height / 2 };
      const index = dropLanding(
        layouts,
        "A1",
        pointer,
        pointer,
        boxes,
        placeOf,
      );
      const landed = layouts[index].graph;
      expect(landed.edges.find((e) => e.target === "A1").source).toBe(target);
    }
  });
});
