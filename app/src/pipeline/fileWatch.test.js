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
        type: "Process",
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
  it("a changed file opens a review; the diagram stays and the changed text becomes the incoming side", async () => {
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A Z",
    });
    await pause();
    const diagram = state().diagrams["a.mmd"];
    expect(diagram).toMatchObject({
      text: "nodes A",
      source: "nodes A",
      diskText: "nodes A Z",
    });
    expect(diagram.review.incoming).toMatchObject({
      text: "nodes A Z",
      source: "nodes A Z",
    });
    expect(diagram.review.incoming.graph.nodes).toHaveLength(2);
  });

  it("a later change replaces the incoming side", async () => {
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A Z",
    });
    await pause();
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A Y",
    });
    await pause();
    expect(state().diagrams["a.mmd"].text).toBe("nodes A");
    expect(state().diagrams["a.mmd"].review.incoming.text).toBe("nodes A Y");
  });

  it("a change back to the diagram's own text closes the review", async () => {
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A Z",
    });
    await pause();
    files.changeOutside({ kind: "changed", path: "a.mmd", source: "nodes A" });
    await pause();
    expect(state().diagrams["a.mmd"]).toMatchObject({
      text: "nodes A",
      review: null,
    });
    expect(isSyncedWithDisk(state().diagrams["a.mmd"])).toBe(true);
  });

  it("incoming text that doesn't parse keeps its error on the incoming side", async () => {
    files.changeOutside({ kind: "changed", path: "a.mmd", source: "broken" });
    await pause();
    expect(state().diagrams["a.mmd"]).toMatchObject({
      text: "nodes A",
      error: null,
    });
    expect(state().diagrams["a.mmd"].review.incoming).toMatchObject({
      text: "broken",
      error: { kind: "parse" },
    });
  });

  it("text that isn't saved yet stays while the change waits for review", async () => {
    await applySource("a.mmd", "nodes A Unsaved", { parse });
    files.changeOutside({
      kind: "changed",
      path: "a.mmd",
      source: "nodes A B",
    });
    await pause();
    expect(state().diagrams["a.mmd"].text).toBe("nodes A Unsaved");
    expect(state().diagrams["a.mmd"].review.incoming.text).toBe("nodes A B");
  });

  it("a new file is offered for review without opening it", async () => {
    files.changeOutside({
      kind: "changed",
      path: "use-cases/c.mmd",
      source: "nodes C",
    });
    await pause();
    expect(state().diagrams["use-cases/c.mmd"]).toMatchObject({
      status: "ready",
      diskText: "nodes C",
      review: { added: true, incoming: { text: "nodes C" } },
    });
    expect(state().tabs).toEqual(["a.mmd"]);
  });

  it("a deleted file opens a review where everything is removed, and keeps the diagram and tab", async () => {
    files.changeOutside({ kind: "removed", path: "a.mmd" });
    await pause();
    expect(state().diagrams["a.mmd"]).toMatchObject({
      text: "nodes A",
      diskText: null,
    });
    expect(state().diagrams["a.mmd"].review.removed).toBe(true);
    expect(state().tabs).toEqual(["a.mmd"]);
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
