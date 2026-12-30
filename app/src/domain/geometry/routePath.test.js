// @vitest-environment node
import { describe, expect, it } from "vitest";
import { routePath, sampleRoute } from "./routePath";

const ROUTE = [
  { x: 0, y: 0 },
  { x: 0, y: 40 },
  { x: 120, y: 80 },
  { x: 120, y: 160 },
];

describe("sampling a route along the curve it is drawn as", () => {
  it("keeps both ends and spreads the points evenly along the curve", () => {
    const samples = sampleRoute(ROUTE, "basis", 33);
    expect(samples).toHaveLength(33);
    expect(samples[0]).toEqual(ROUTE[0]);
    expect(samples.at(-1).x).toBeCloseTo(ROUTE.at(-1).x, 6);
    expect(samples.at(-1).y).toBeCloseTo(ROUTE.at(-1).y, 6);

    const steps = samples
      .slice(1)
      .map((p, i) => Math.hypot(p.x - samples[i].x, p.y - samples[i].y));
    const shortest = Math.min(...steps);
    const longest = Math.max(...steps);
    expect(longest - shortest).toBeLessThan(0.5);
  });

  it("follows the smoothed curve, not the straight lines between its control points", () => {
    // A basis curve passes inside its control polygon's corners, so halfway
    // along it isn't the polygon's own halfway point.
    const halfway = sampleRoute(ROUTE, "basis", 3)[1];
    const straightHalfway = sampleRoute(ROUTE, undefined, 3)[1];
    expect(
      Math.hypot(halfway.x - straightHalfway.x, halfway.y - straightHalfway.y),
    ).toBeGreaterThan(1);
  });
});

describe("a route with right angles", () => {
  it("is drawn as straight lines with rounded corners", () => {
    const corner = [
      { x: 0, y: 0 },
      { x: 0, y: 40 },
      { x: 60, y: 40 },
    ];
    const path = routePath(corner, "orthogonal");
    expect(path).toMatch(/^M0,0L0,32C.*8,40L60,40$/);
  });

  it("rounds a corner next to a short line less", () => {
    const step = [
      { x: 0, y: 0 },
      { x: 0, y: 40 },
      { x: 4, y: 40 },
      { x: 4, y: 80 },
    ];
    const path = routePath(step, "orthogonal");
    expect(path).toMatch(/^M0,0L0,38C.*2,40L2,40C.*4,42L4,80$/);
  });
});
