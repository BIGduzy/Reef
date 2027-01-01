// @vitest-environment node
import { describe, expect, it } from "vitest";
import { keyAction } from "./keymap";

const press = (key, extra = {}) => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

describe("keyAction", () => {
  it("finds the action of a key for the selection", () => {
    expect(keyAction(press("Delete"), "node").action).toBe("delete");
    expect(keyAction(press("Enter"), "edge").action).toBe("rename");
    expect(keyAction(press("2"), "edge").action).toBe("pick");
    expect(keyAction(press(" "), null).action).toBe("fit");
    expect(
      keyAction(press("ArrowLeft", { shiftKey: true }), "node"),
    ).toMatchObject({ action: "move", shift: true });
  });

  it("has one key per action", () => {
    for (const key of ["F2", "Tab", "Backspace"])
      expect(keyAction(press(key), "node")).toBe(null);
  });

  it("ignores keys that need a selection, or a node, when there is none", () => {
    expect(keyAction(press("Delete"), null)).toBe(null);
    expect(keyAction(press("n"), "edge")).toBe(null);
    expect(keyAction(press("ArrowUp"), null).action).toBe("move");
  });

  it("adds after a node, and on its own with nothing or a subgraph selected", () => {
    expect(keyAction(press("n"), "node").action).toBe("addNext");
    expect(keyAction(press("n"), "subgraph").action).toBe("addAlone");
    expect(keyAction(press("n"), null).action).toBe("addAlone");
  });

  it("leaves keys with Ctrl, Cmd or Alt to the browser", () => {
    expect(keyAction(press("c", { ctrlKey: true }), "node")).toBe(null);
    expect(keyAction(press("Delete", { metaKey: true }), "node")).toBe(null);
  });
});
