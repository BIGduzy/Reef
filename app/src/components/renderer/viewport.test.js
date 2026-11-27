import { describe, expect, it } from "vitest";
import { fitViewport, overlayPadding } from "./viewport";

/**
 * Element whose box is fixed, since jsdom has no layout
 *
 * @param {string} className Class name of the element
 * @param {Object} rect Box of the element on screen
 * @returns {HTMLElement}
 */
function boxed(className, rect) {
  const element = document.createElement("div");
  element.className = className;
  const box = {
    ...rect,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
  };
  element.getBoundingClientRect = () => box;
  return element;
}

describe("overlayPadding", () => {
  it("gives each panel room on the side where it costs the view the least", () => {
    const view = boxed("react-flow", {
      left: 0,
      top: 0,
      width: 1000,
      height: 600,
    });
    // A short, wide legend in the bottom left takes room at the bottom.
    view.append(
      boxed("react-flow__panel", {
        left: 10,
        top: 540,
        width: 300,
        height: 50,
      }),
    );
    // A tall, narrow shortcuts window in the top right takes room on the right.
    view.append(
      boxed("react-flow__panel", {
        left: 640,
        top: 10,
        width: 350,
        height: 400,
      }),
    );
    expect(overlayPadding(view)).toEqual({
      top: 0,
      right: 360,
      bottom: 60,
      left: 0,
    });
  });
});

describe("fitViewport", () => {
  it("centers the area in the room the padding leaves", () => {
    const viewport = fitViewport(
      { x: 0, y: 0, width: 100, height: 100 },
      { width: 1000, height: 600 },
      { top: 0, right: 360, bottom: 60, left: 0 },
    );
    // 576 pixels across and 476 down are left, so the area is shown at 2x, the most a fit zooms.
    expect(viewport.zoom).toBe(2);
    expect(viewport.x).toBe(32 + (1000 - 360 - 64 - 200) / 2);
    expect(viewport.y).toBe(32 + (600 - 60 - 64 - 200) / 2);
  });
});
