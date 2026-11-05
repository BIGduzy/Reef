// Tests for the transition between layouts and the drawn sizes and routes of nodes and relations.
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  drawnRoutes,
  drawnSizes,
  sampleRoute,
  useLayoutTransition,
} from "../harness";

/**
 * Positioned node of 100 by 50
 *
 * @param {string} id Node id
 * @param {number} x Horizontal position
 * @param {number} [y] Vertical position, 0 by default
 * @returns {Object}
 */
const box = (id, x, y = 0) => ({ id, x, y, width: 100, height: 50 });
/**
 * Positional model with basis curves
 *
 * @param {Object[]} nodes Positioned nodes
 * @param {Object[]} [edges] Positioned edges, none by default
 * @returns {Object}
 */
const model = (nodes, edges = []) => ({ nodes, edges, edgeCurve: "basis" });

// The layout transition, rendered as a hook.
let hook;
const shown = () => hook.result.current;
/**
 * Moves the layout transition to a new target layout
 *
 * Renders the transition on the first call.
 *
 * @param {Object} target Positional model to move to
 * @returns {void}
 */
function show(target) {
  if (!hook)
    hook = renderHook((props) => useLayoutTransition(props.target), {
      initialProps: { target },
    });
  else hook.rerender({ target });
}

afterEach(() => {
  vi.useRealTimers();
  hook = undefined;
});

describe("moving between layouts", () => {
  it("snaps on the first layout", async () => {
    const first = model([box("A", 0)]);
    show(first);
    expect(shown().model).toBe(first);
  });

  it("glides over 240 ms with ease-out, fades new nodes in, then settles on the new layout", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    show(model([box("A", 0)]));
    const next = model([box("A", 100), box("B", 300)]);
    show(next);
    expect(shown().model).not.toBe(next);
    expect(shown().entering.nodes.has("B")).toBe(true);

    // Fake animation frames run every 16 ms, so the last frame within 120 ms is at 112 ms. Ease-out
    // cubic is 1 - (1 - t)^3.
    await act(async () => vi.advanceTimersByTime(120));
    const partWay = shown().model.nodes.find((n) => n.id === "A").x;
    expect(partWay).toBeCloseTo(100 * (1 - (1 - 112 / 240) ** 3), 6);

    await act(async () => vi.advanceTimersByTime(140));
    expect(shown().model).toBe(next);
    expect(shown().entering.nodes.size).toBe(0);
  });

  it("snaps when no node is shared, when nothing moved, and with reduced motion", async () => {
    show(model([box("A", 0)]));
    const unrelated = model([box("Z", 50)]);
    show(unrelated);
    expect(shown().model).toBe(unrelated);

    const same = model([box("Z", 50)]);
    show(same);
    expect(shown().model).toBe(same);

    const matchMedia = window.matchMedia;
    window.matchMedia = (query) => ({
      ...matchMedia(query),
      matches: query === "(prefers-reduced-motion: reduce)",
    });
    const moved = model([box("Z", 400)]);
    show(moved);
    expect(shown().model).toBe(moved);
    window.matchMedia = matchMedia;
  });
});

describe("node sizes", () => {
  it("width from the label, minimum 160; height 56; diamonds 1.6× wider at 1.8 : 1", () => {
    const sizes = drawnSizes({
      nodes: [
        { id: "short", label: "Hi", shape: "squareRect" },
        { id: "long", label: "A much longer label here", shape: "squareRect" },
        { id: "diamond", label: "Hi", shape: "diamond" },
      ],
      edges: [{ id: "e", source: "short", target: "long", label: "yes" }],
    });
    expect(sizes.nodes.get("short")).toEqual({ width: 160, height: 56 });
    expect(sizes.nodes.get("long")).toEqual({ width: 24 * 8 + 32, height: 56 });
    expect(sizes.nodes.get("diamond")).toEqual({
      width: 256,
      height: 256 / 1.8,
    });
    expect(sizes.labels.get("e")).toEqual({ width: 24, height: 18 });
  });
});

describe("drawn routes", () => {
  it("an unlabelled relation gets its label spot halfway along the drawn line", () => {
    const graph = {
      nodes: [
        { id: "A", shape: "squareRect" },
        { id: "B", shape: "squareRect" },
      ],
      edges: [{ id: "e", source: "A", target: "B" }],
    };
    const positioned = {
      nodes: [box("A", 0, 0), box("B", 0, 200)],
      edges: [
        {
          id: "e",
          points: [
            { x: 50, y: 50 },
            { x: 50, y: 125 },
            { x: 50, y: 200 },
          ],
          labelPos: null,
        },
      ],
      edgeCurve: "basis",
    };
    const drawn = drawnRoutes(graph, positioned);
    const route = drawn.edges[0];
    expect(route.points[0]).toEqual({ x: 50, y: 57 });
    expect(route.points.at(-1)).toEqual({ x: 50, y: 193 });
    expect(route.labelPos).toEqual(sampleRoute(route.points, "basis", 3)[1]);
  });
});
