import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SelectionFollower } from "./SelectionFollower";

const setCenter = vi.fn();
vi.mock("@xyflow/react", () => ({
  useReactFlow: () => ({
    getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
    setCenter,
  }),
  useViewportStore: (select) => select({ width: 800, height: 600 }),
}));

const IN_VIEW = { x: 100, y: 100, width: 120, height: 40 };
const OUT_OF_VIEW = { x: 100, y: 900, width: 120, height: 40 };

beforeEach(() => {
  setCenter.mockClear();
});

describe("SelectionFollower", () => {
  it("pans to a new selection out of view, and not to one in view", () => {
    const view = render(
      <SelectionFollower box={IN_VIEW} selectionKey="node:A" />,
    );
    expect(setCenter).not.toHaveBeenCalled();
    view.rerender(
      <SelectionFollower box={OUT_OF_VIEW} selectionKey="node:B" />,
    );
    expect(setCenter).toHaveBeenCalledWith(160, 920, {
      zoom: 1,
      duration: 200,
    });
  });

  it("stays put for a node as near the edge as a fit can leave it", () => {
    render(
      <SelectionFollower
        box={{ x: 32, y: 528, width: 120, height: 40 }}
        selectionKey="node:A"
      />,
    );
    expect(setCenter).not.toHaveBeenCalled();
  });

  it("follows a new node once its box is there, and only once", () => {
    const view = render(
      <SelectionFollower box={null} selectionKey="node:New" />,
    );
    expect(setCenter).not.toHaveBeenCalled();
    view.rerender(
      <SelectionFollower box={OUT_OF_VIEW} selectionKey="node:New" />,
    );
    expect(setCenter).toHaveBeenCalledTimes(1);
    view.rerender(
      <SelectionFollower
        box={{ ...OUT_OF_VIEW, y: 1000 }}
        selectionKey="node:New"
      />,
    );
    expect(setCenter).toHaveBeenCalledTimes(1);
  });

  it("follows the same selection again after it was deselected", () => {
    const view = render(
      <SelectionFollower box={OUT_OF_VIEW} selectionKey="node:A" />,
    );
    view.rerender(<SelectionFollower box={null} selectionKey={null} />);
    view.rerender(
      <SelectionFollower box={OUT_OF_VIEW} selectionKey="node:A" />,
    );
    expect(setCenter).toHaveBeenCalledTimes(2);
  });
});
