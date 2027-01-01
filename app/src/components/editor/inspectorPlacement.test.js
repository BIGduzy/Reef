import { describe, expect, it } from "vitest";
import { inspectorPlacement } from "./inspectorPlacement";

const VIEW = { x: 0, y: 0, zoom: 1, width: 1000, height: 800 };
const SIZE = { width: 300, height: 100 };
const boxAt = (x, y) => ({ x, y, width: 200, height: 80 });

describe("inspectorPlacement", () => {
  it("goes above the middle of what it is for", () => {
    expect(inspectorPlacement(boxAt(400, 300), VIEW, SIZE)).toEqual({
      x: 350,
      y: 190,
    });
  });

  it("takes the viewport into account", () => {
    const view = { ...VIEW, x: 100, y: 50, zoom: 0.5 };
    expect(inspectorPlacement(boxAt(400, 300), view, SIZE)).toEqual({
      x: 200,
      y: 90,
    });
  });

  it("goes below when there is no room above", () => {
    expect(inspectorPlacement(boxAt(400, 20), VIEW, SIZE).y).toBe(110);
  });

  it("stays in the view when there is no room above or below", () => {
    const tall = { x: 400, y: 20, width: 200, height: 760 };
    expect(inspectorPlacement(tall, VIEW, SIZE).y).toBe(8);
  });

  it("moves sideways to stay in the view", () => {
    expect(inspectorPlacement(boxAt(-50, 300), VIEW, SIZE).x).toBe(8);
    expect(inspectorPlacement(boxAt(900, 300), VIEW, SIZE).x).toBe(692);
  });

  it("goes out of view with what it is for", () => {
    expect(inspectorPlacement(boxAt(400, -500), VIEW, SIZE).y).toBe(-610);
  });
});
