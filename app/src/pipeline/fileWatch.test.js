// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isSyncedWithDisk, useDiagramStore } from "../stores/diagramStore";
import { memoryFiles } from "../test/memoryFiles";
import { applySource } from "./applySource";
import { startFileWatch } from "./fileWatch";
import { openProject } from "./openProject";

// Stand-in for Mermaid's parser. "nodes A B" parses to a flowchart with those nodes, anything else
// fails.
async function parse(source) {
  if (!source.startsWith("nodes "))
    return { type: null, graphModel: null, error: `bad: ${source}` };
  const ids = source.slice(6).trim().split(" ");
  return {
    type: "Flowchart",
    graphModel: {
      nodes: ids.map((id) => ({
        id,
        label: id,
        shape: "squareRect",
        role: "Process",
        style: null,
        className: null,
      })),
      edges: [],
      classDefs: [],
    },
    error: null,
  };
}

const PROJECT = {
  path: "~/work/docs",
  files: [
    { path: "a.mmd", source: "nodes A" },
    { path: "flows/b.mmd", source: "nodes B" },
  ],
};

const state = () => useDiagramStore.getState();
const pause = () => new Promise((resolve) => setTimeout(resolve, 10));
let files;
let stop;

beforeEach(async () => {
  useDiagramStore.setState({ tabs: [], activeTab: null, diagrams: {} });
  files = memoryFiles(PROJECT);
  await openProject({ files, parse });
  state().openDiagram("a.mmd");
  stop = startFileWatch({ files, parse });
});
afterEach(() => stop());

describe("files changed outside Reef", () => {
  it("a changed file's text is applied and counts as saved", async () => {
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A Z",
    });
    await pause();
    expect(state().diagrams["a.mmd"]).toMatchObject({
      text: "nodes A Z",
      source: "nodes A Z",
      status: "ready",
    });
    expect(state().diagrams["a.mmd"].graph.nodes).toHaveLength(2);
    expect(isSyncedWithDisk(state().diagrams["a.mmd"])).toBe(true);
  });

  it("text that doesn't parse keeps the last good diagram and shows the error", async () => {
    files.changeOutside({ kind: "changed", path: "a.mmd", source: "broken" });
    await pause();
    expect(state().diagrams["a.mmd"]).toMatchObject({
      text: "broken",
      source: "nodes A",
    });
    expect(state().diagrams["a.mmd"].error.kind).toBe("parse");
  });

  it("the newest write wins over text that isn't saved yet", async () => {
    await applySource("a.mmd", "nodes A Unsaved", { parse });
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A B",
    });
    await pause();
    expect(state().diagrams["a.mmd"].text).toBe("nodes A B");
  });

  it("a new file is loaded without opening it", async () => {
    files.changeOutside({
      kind: "changed",
      path: "use-cases/c.mmd",
      source: "nodes C",
    });
    await pause();
    expect(state().diagrams["use-cases/c.mmd"]).toMatchObject({
      status: "ready",
      diskText: "nodes C",
    });
    expect(state().tabs).toEqual(["a.mmd"]);
  });

  it("a deleted file's diagram and tab are removed", async () => {
    files.changeOutside({ kind: "removed", path: "a.mmd" });
    await pause();
    expect(state().diagrams["a.mmd"]).toBeUndefined();
    expect(state().tabs).toEqual([]);
  });

  it("a change to the text the app already holds is ignored", async () => {
    const before = state().diagrams["flows/b.mmd"];
    files.changeOutside({
      kind: "changed",
      path: "flows/b.mmd",
      source: "nodes B",
    });
    await pause();
    expect(state().diagrams["flows/b.mmd"]).toBe(before);
  });
});
