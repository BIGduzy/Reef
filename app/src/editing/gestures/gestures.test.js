// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DRAG_THRESHOLD,
  createRelation,
  hasLeftOrigin,
  idle as createIdle,
} from "./createRelation";
import { DOUBLE_CLICK_WINDOW_MS, doubleClick, waiting } from "./doubleClick";
import { idle as renameIdle, inlineRename, isRenaming } from "./inlineRename";
import {
  idle as reconnectIdle,
  nearestEnd,
  reconnectRelation,
} from "./reconnectRelation";
import { idle as dragIdle, tabDrag } from "./tabDrag";

const graph = {
  nodes: [
    { id: "S", role: "Start" },
    { id: "P", role: "Process" },
    { id: "Q", role: "Process" },
  ],
  edges: [{ id: "e1", source: "S", target: "P" }],
};

describe("createRelation", () => {
  const run = (events) =>
    events.reduce(
      (state, event) => createRelation(state, event, graph),
      createIdle,
    );

  it("starts after React Flow reports the 5 px drag, and adds a relation on an allowed drop", () => {
    expect(DRAG_THRESHOLD).toBe(5);
    const result = run([
      { type: "start", nodeId: "P" },
      { type: "drop", source: "P", target: "Q" },
    ]);
    expect(result).toEqual({
      state: "idle",
      command: { kind: "addEdge", source: "P", target: "Q" },
    });
  });

  it("refuses a drop on the start node until the pointer has left it", () => {
    expect(
      run([
        { type: "start", nodeId: "P" },
        { type: "drop", source: "P", target: "P" },
      ]).command,
    ).toBeUndefined();
    const left = run([{ type: "start", nodeId: "P" }, { type: "leaveOrigin" }]);
    expect(hasLeftOrigin(left)).toBe(true);
    expect(
      createRelation(left, { type: "drop", source: "P", target: "P" }, graph)
        .command,
    ).toEqual({ kind: "addEdge", source: "P", target: "P" });
  });

  it("changes nothing after it is cancelled, and the next drag works again", () => {
    const cancelled = run([
      { type: "start", nodeId: "P" },
      { type: "leaveOrigin" },
      { type: "cancel" },
      { type: "drop", source: "P", target: "Q" },
    ]);
    expect(cancelled.command).toBeUndefined();
    const released = createRelation(
      cancelled,
      { type: "release", source: "P", overNode: false },
      graph,
    );
    expect(released).toEqual(createIdle);
    const next = createRelation(
      cancelled,
      { type: "start", nodeId: "P" },
      graph,
    );
    expect(
      createRelation(next, { type: "drop", source: "P", target: "Q" }, graph)
        .command,
    ).toEqual({ kind: "addEdge", source: "P", target: "Q" });
  });

  it("a release over empty canvas adds a new step when the source has room; not while reconnecting", () => {
    const start = run([{ type: "start", nodeId: "P" }]);
    expect(
      createRelation(
        start,
        { type: "release", source: "P", overNode: false },
        graph,
      ).command,
    ).toEqual({ kind: "addNodeFrom", source: "P" });
    expect(
      createRelation(
        start,
        { type: "release", source: "P", overNode: true },
        graph,
      ).command,
    ).toBeUndefined();
    expect(
      createRelation(
        start,
        { type: "release", source: "S", overNode: false },
        graph,
      ).command,
    ).toBeUndefined();
    expect(
      createRelation(
        start,
        { type: "release", source: "P", overNode: false, reconnecting: true },
        graph,
      ).command,
    ).toBeUndefined();
  });
});

describe("reconnectRelation", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 0, y: 100 },
  ];

  it("picks the nearer end on grab, moves on start, sets endpoints on an allowed drop, ends idle", () => {
    expect(nearestEnd(points, { x: 0, y: 90 })).toBe("target");
    expect(nearestEnd(points, { x: 0, y: 10 })).toBe("source");
    const pressed = reconnectRelation(
      reconnectIdle,
      { type: "grab", edge: "e1", points, point: { x: 0, y: 90 } },
      graph,
    );
    expect(pressed).toEqual({ state: "pressed", edge: "e1", end: "target" });
    const moving = reconnectRelation(pressed, { type: "start" }, graph);
    expect(moving).toEqual({ state: "moving", edge: "e1" });
    const dropped = reconnectRelation(
      moving,
      { type: "drop", source: "S", target: "Q" },
      graph,
    );
    expect(dropped.command).toEqual({
      kind: "setEdgeEndpoints",
      edge: "e1",
      source: "S",
      target: "Q",
    });
    expect(reconnectRelation(dropped, { type: "end" }, graph)).toEqual(
      reconnectIdle,
    );
  });

  it("a drop after it is cancelled changes nothing", () => {
    const cancelled = reconnectRelation(
      { state: "moving", edge: "e1" },
      { type: "cancel" },
      graph,
    );
    expect(
      reconnectRelation(
        cancelled,
        { type: "drop", source: "S", target: "Q" },
        graph,
      ),
    ).toEqual(reconnectIdle);
  });

  it("a refused drop changes nothing", () => {
    const moving = { state: "moving", edge: "e1" };
    expect(
      reconnectRelation(
        moving,
        { type: "drop", source: "Q", target: "S" },
        graph,
      ).command,
    ).toBeUndefined();
  });
});

describe("inlineRename", () => {
  const open = (kind, id) =>
    inlineRename(renameIdle, { type: "open", target: { kind, id } });

  it("commits a node label as typed, a relation label trimmed (empty removes it), a class name only when changed", () => {
    expect(isRenaming(open("node", "A"), "node", "A")).toBe(true);
    expect(
      inlineRename(open("node", "A"), { type: "commit", value: " Hi " })
        .command,
    ).toEqual({ kind: "setNodeLabel", node: "A", label: " Hi " });
    expect(
      inlineRename(open("edge", "e"), { type: "commit", value: "  go  " })
        .command,
    ).toEqual({ kind: "setEdgeLabel", edge: "e", label: "go" });
    expect(
      inlineRename(open("edge", "e"), { type: "commit", value: "   " }).command,
    ).toEqual({ kind: "setEdgeLabel", edge: "e", label: null });
    expect(
      inlineRename(open("class", "Warn"), { type: "commit", value: " Alert " })
        .command,
    ).toEqual({ kind: "renameClass", from: "Warn", to: "Alert" });
    expect(
      inlineRename(open("class", "Warn"), { type: "commit", value: "Warn" })
        .command,
    ).toBeUndefined();
    expect(
      inlineRename(open("class", "Warn"), { type: "commit", value: "  " })
        .command,
    ).toBeUndefined();
  });

  it("a second commit after closing does nothing; cancel closes without a command", () => {
    expect(inlineRename(renameIdle, { type: "commit", value: "x" })).toEqual(
      renameIdle,
    );
    expect(inlineRename(open("node", "A"), { type: "cancel" })).toEqual(
      renameIdle,
    );
  });
});

describe("doubleClick", () => {
  it("two clicks within 400 ms make a double-click; 400 ms or more apart do not", () => {
    expect(DOUBLE_CLICK_WINDOW_MS).toBe(400);
    const once = doubleClick(waiting, { type: "click", at: 1000 });
    expect(doubleClick(once, { type: "click", at: 1399 }).isDoubleClick).toBe(
      true,
    );
    expect(
      doubleClick(once, { type: "click", at: 1400 }).isDoubleClick,
    ).toBeUndefined();
  });
});

describe("tabDrag", () => {
  it("activates the dragged tab, reorders over others, and ends idle", () => {
    const started = tabDrag(dragIdle, { type: "dragStart", tab: "a" });
    expect(started.effect).toEqual({ kind: "activate", tab: "a" });
    expect(
      tabDrag(started, { type: "dragEnter", tab: "a" }).effect,
    ).toBeUndefined();
    expect(tabDrag(started, { type: "dragEnter", tab: "b" }).effect).toEqual({
      kind: "reorder",
      from: "a",
      to: "b",
    });
    expect(
      tabDrag(dragIdle, { type: "dragEnter", tab: "b" }).effect,
    ).toBeUndefined();
    expect(tabDrag(started, { type: "dragEnd" })).toEqual(dragIdle);
  });
});
