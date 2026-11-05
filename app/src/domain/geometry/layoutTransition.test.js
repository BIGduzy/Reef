// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DURATION_MS,
  easeOutCubic,
  frameBetween,
  startTransition,
} from "./layoutTransition";

const box = (id, x) => ({ id, x, y: 0, width: 100, height: 50 });
const model = (...nodes) => ({ nodes, edges: [], edgeCurve: "basis" });
const frame = (...nodes) => ({
  nodes: new Map(nodes.map((n) => [n.id, n])),
  edges: new Map(),
});

describe("startTransition", () => {
  it("moves when a shared node moved, and marks new nodes as entering", () => {
    const transition = startTransition(
      model(box("A", 100), box("B", 0)),
      frame(box("A", 0)),
      false,
    );
    expect(transition.from).not.toBe(null);
    expect([...transition.entering.nodes]).toEqual(["B"]);
  });

  it("snaps on the first layout, with nothing shared, with nothing moved, and with reduced motion", () => {
    expect(startTransition(model(box("A", 0)), null, false).from).toBe(null);
    expect(
      startTransition(model(box("Z", 0)), frame(box("A", 0)), false).from,
    ).toBe(null);
    expect(
      startTransition(model(box("A", 0)), frame(box("A", 0)), false).from,
    ).toBe(null);
    expect(
      startTransition(model(box("A", 100)), frame(box("A", 0)), true).from,
    ).toBe(null);
  });
});

describe("frames", () => {
  it("last 240 ms, ease out, and interpolate boxes", () => {
    expect(DURATION_MS).toBe(240);
    expect(easeOutCubic(0.5)).toBe(0.875);
    const mid = frameBetween(
      frame(box("A", 0)),
      frame(box("A", 100), box("B", 50)),
      0.5,
    );
    expect(mid.nodes.get("A").x).toBe(50);
    expect(mid.nodes.get("B").x).toBe(50);
  });
});
