// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { canAcceptReview, useDiagramStore } from "../stores/diagramStore";
import { memoryFiles } from "../test/memoryFiles";
import { applySource } from "./applySource";
import { deleteDiagram } from "./deleteDiagram";
import { startDiskSync, whenWritten } from "./diskSync";
import { startFileWatch } from "./fileWatch";
import { openProject } from "./openProject";
import { renameDiagram } from "./renameDiagram";
import {
  acceptChange,
  acceptReview,
  rejectChange,
  rejectReview,
  reviewIncoming,
  startReviewDiff,
} from "./review";

// Exercise actual Mermaid source ranges while keeping layout tests independent of the DOM.
function flow(ids) {
  return (
    "flowchart TD\n" +
    ids
      .split(" ")
      .map((id) => "    " + id + "[" + id + "]\n")
      .join("")
  );
}

async function parse(source) {
  let ids;
  if (source.startsWith("flowchart"))
    ids = [...source.matchAll(/^\s+(\w+)\[/gm)].map((m) => m[1]);
  else return { type: null, graphModel: null, error: `bad: ${source}` };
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
        parent: null,
      })),
      edges: [],
      subgraphs: [],
      classDefs: [],
    },
    error: null,
  };
}

const PROJECT = {
  path: "~/work/docs",
  files: [{ path: "a.mmd", source: flow("A B") }],
};

const state = () => useDiagramStore.getState();
const diagram = () => state().diagrams["a.mmd"];
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
let files;
let stops;

beforeEach(async () => {
  useDiagramStore.setState({ tabs: [], activeTab: null, diagrams: {} });
  files = memoryFiles(PROJECT);
  await openProject({ files, parse });
  state().openDiagram("a.mmd");
  stops = [
    startFileWatch({ files, parse }),
    startDiskSync({ files }),
    startReviewDiff(),
  ];
});
afterEach(() => stops.forEach((stop) => stop()));

/**
 * Changes a.mmd as if an agent changed it, and waits for the change to be applied
 *
 * @param {string} source New text of the file
 * @returns {Promise<void>}
 */
async function changeOutside(source) {
  files.changeOutside({ kind: "changed", path: "a.mmd", source });
  await pause();
}

describe("reviewing a change made outside Reef", () => {
  it("edits during a review change the diagram but aren't written", async () => {
    await changeOutside(flow("A B C"));
    await applySource("a.mmd", flow("A B D"), { parse });
    await pause();
    expect(diagram().text).toBe(flow("A B D"));
    expect(files.contents.get("a.mmd")).toBe(flow("A B C"));
  });

  it("accepting all preserves independent draft additions", async () => {
    await changeOutside(flow("A B C"));
    await applySource("a.mmd", flow("A B D"), { parse });
    acceptReview("a.mmd");
    await pause();
    expect(diagram().review).toBeNull();
    expect(diagram().graph.nodes.map((n) => n.id)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
    expect(files.contents.get("a.mmd")).toBe(diagram().text);
  });

  it("rejecting all keeps the diagram and writes it to the file", async () => {
    await changeOutside(flow("A C"));
    rejectReview("a.mmd");
    await whenWritten("a.mmd");
    expect(diagram()).toMatchObject({ text: flow("A B"), review: null });
    expect(files.contents.get("a.mmd")).toBe(flow("A B"));
  });

  it("keeps a newer outside change when a rejected line finishes parsing later", async () => {
    await changeOutside(flow("A B C D"));
    let finish;
    const pending = reviewIncoming("a.mmd", flow("A B D"), {
      parse: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });
    expect(canAcceptReview(diagram())).toBe(false);
    await changeOutside(flow("A B Z"));
    finish(await parse(flow("A B D")));
    await pending;
    expect(diagram().review.incoming.text).toBe(flow("A B Z"));
  });

  it("keeps earlier accepts and rejects when accepting the remaining changes", async () => {
    await changeOutside(flow("A B C D E"));
    await acceptChange("a.mmd", { kind: "node", id: "C" }, { parse });
    await rejectChange("a.mmd", { kind: "node", id: "D" }, { parse });
    expect(diagram().graph.nodes.map((n) => n.id)).toEqual(["A", "B", "C"]);
    expect(diagram().review.incoming.graph.nodes.map((n) => n.id)).toEqual([
      "A",
      "B",
      "C",
      "E",
    ]);
    expect(files.contents.get("a.mmd")).toBe(flow("A B C D E"));
    acceptReview("a.mmd");
    await whenWritten("a.mmd");
    expect(diagram().graph.nodes.map((n) => n.id)).toEqual([
      "A",
      "B",
      "C",
      "E",
    ]);
    expect(files.contents.get("a.mmd")).toBe(diagram().text);
  });

  it("restores the original source exactly when rejecting the last visual change", async () => {
    await changeOutside(flow("A"));
    await rejectChange("a.mmd", { kind: "node", id: "B" }, { parse });
    await whenWritten("a.mmd");
    expect(diagram().review).toBeNull();
    expect(files.contents.get("a.mmd")).toBe(flow("A B"));
  });

  it("leaves new comments for review after rejecting the last node", async () => {
    await changeOutside(
      "flowchart TD\n    %% Still to review\n    A[A]\n    B[B]\n    C[C]\n",
    );
    await rejectChange("a.mmd", { kind: "node", id: "C" }, { parse });
    expect(diagram().review.incoming.text).toContain("%% Still to review");
    expect(diagram().review.incoming.text).not.toContain("C[C]");
    expect(diagram().text).toBe(flow("A B"));
  });

  it("retains a rejection through an unrelated write without changing disk", async () => {
    await changeOutside(flow("A B C D"));
    await rejectChange("a.mmd", { kind: "node", id: "C" });
    await changeOutside(flow("A B C D Z"));
    expect(diagram().review.changes.map((c) => c.id)).toEqual([
      "node:D",
      "node:Z",
    ]);
    expect(files.contents.get("a.mmd")).toBe(flow("A B C D Z"));
  });

  it("accepting one change takes it into the diagram without writing it", async () => {
    await changeOutside(flow("A B C D"));
    await acceptChange("a.mmd", { kind: "node", id: "C" }, { parse });
    await pause();
    expect(diagram().graph.nodes.map((n) => n.id)).toEqual(["A", "B", "C"]);
    expect(diagram().review).not.toBe(null);
    expect(diagram().review.diff.marks.nodes.get("D")).toBe("added");
    expect(files.contents.get("a.mmd")).toBe(flow("A B C D"));
  });

  it("accepting the last change takes the changed file as it is and closes the review", async () => {
    await changeOutside(flow("A B C"));
    await acceptChange("a.mmd", { kind: "node", id: "C" }, { parse });
    expect(diagram()).toMatchObject({ text: flow("A B C"), review: null });
  });

  it("editing the text into the changed file's text closes the review", async () => {
    await changeOutside(flow("A B C"));
    await applySource("a.mmd", flow("A B C"), { parse });
    await pause();
    expect(diagram()).toMatchObject({ text: flow("A B C"), review: null });
  });

  it("text that doesn't parse can't be accepted, but can be rejected", async () => {
    await changeOutside("broken");
    expect(canAcceptReview(diagram())).toBe(false);
    acceptReview("a.mmd");
    expect(diagram().review).not.toBe(null);

    rejectReview("a.mmd");
    await whenWritten("a.mmd");
    expect(files.contents.get("a.mmd")).toBe(flow("A B"));
  });

  it("accepting a deleted file removes the diagram and its tab", async () => {
    files.changeOutside({ kind: "removed", path: "a.mmd" });
    await pause();
    acceptReview("a.mmd");
    expect(diagram()).toBeUndefined();
    expect(state().tabs).toEqual([]);
  });

  it("rejecting a deleted file writes it back", async () => {
    files.changeOutside({ kind: "removed", path: "a.mmd" });
    await pause();
    rejectReview("a.mmd");
    await whenWritten("a.mmd");
    expect(files.contents.get("a.mmd")).toBe(flow("A B"));
    expect(diagram().review).toBe(null);
  });
});

describe("the differences of a review", () => {
  it("are made as text and as one laid out diagram, from the diagram to the changed file", async () => {
    await changeOutside(flow("A C"));
    const { diff } = diagram().review;
    expect(diff.lines).toEqual([
      { kind: "kept", text: "flowchart TD" },
      { kind: "kept", text: "    A[A]" },
      { kind: "removed", text: "    B[B]" },
      { kind: "added", text: "    C[C]" },
    ]);
    expect(diff.graph.nodes.map((n) => n.id)).toEqual(["A", "C", "B"]);
    expect(Object.fromEntries(diff.marks.nodes)).toEqual({
      C: "added",
      B: "removed",
    });
    expect(diff.positioned.nodes).toHaveLength(3);
  });

  it("follow edits made to the diagram during the review", async () => {
    await changeOutside(flow("A C"));
    await applySource("a.mmd", flow("A B C"), { parse });
    await pause();
    expect(Object.fromEntries(diagram().review.diff.marks.nodes)).toEqual({
      B: "removed",
    });
  });

  it("have no diagram while the changed text doesn't parse", async () => {
    await changeOutside("broken");
    const { diff } = diagram().review;
    expect(diff.lines).toEqual([
      { kind: "removed", text: "flowchart TD" },
      { kind: "removed", text: "    A[A]" },
      { kind: "removed", text: "    B[B]" },
      { kind: "added", text: "broken" },
    ]);
    expect(diff.positioned).toBe(null);
  });

  it("of a deleted file show everything as removed", async () => {
    files.changeOutside({ kind: "removed", path: "a.mmd" });
    await pause();
    const { diff } = diagram().review;
    expect(diff.lines).toEqual([
      { kind: "removed", text: "flowchart TD" },
      { kind: "removed", text: "    A[A]" },
      { kind: "removed", text: "    B[B]" },
    ]);
    expect(Object.fromEntries(diff.marks.nodes)).toEqual({
      A: "removed",
      B: "removed",
    });
  });
});

describe("renaming or deleting a diagram during a review", () => {
  const moved = () => state().diagrams["flows/b.mmd"];

  it("renaming keeps the review; accepting all takes the changed file under the new path", async () => {
    await changeOutside(flow("A B C"));
    await renameDiagram("a.mmd", "flows/b", { files, parse });
    await pause();
    expect(state().diagrams["a.mmd"]).toBeUndefined();
    expect(moved().review.incoming.text).toBe(flow("A B C"));
    expect(files.contents.get("flows/b.mmd")).toBe(flow("A B C"));
    expect(files.contents.has("a.mmd")).toBe(false);

    acceptReview("flows/b.mmd");
    await pause();
    expect(moved()).toMatchObject({ text: flow("A B C"), review: null });
    expect(files.contents.get("flows/b.mmd")).toBe(flow("A B C"));
  });

  it("renaming keeps the review; rejecting all writes the diagram under the new path", async () => {
    await changeOutside(flow("A B C"));
    await renameDiagram("a.mmd", "flows/b", { files, parse });
    rejectReview("flows/b.mmd");
    await whenWritten("flows/b.mmd");
    expect(moved()).toMatchObject({ text: flow("A B"), review: null });
    expect(files.contents.get("flows/b.mmd")).toBe(flow("A B"));
    expect(files.contents.has("a.mmd")).toBe(false);
  });

  it("a later change to the renamed file replaces the incoming side", async () => {
    await changeOutside(flow("A B C"));
    await renameDiagram("a.mmd", "flows/b", { files, parse });
    files.changeOutside({
      kind: "changed",
      path: "flows/b.mmd",
      source: flow("A B D"),
    });
    await pause();
    expect(moved().review.incoming.text).toBe(flow("A B D"));
  });

  it("deleting removes the diagram, its tab and its file, and nothing writes it back", async () => {
    await changeOutside(flow("A B C"));
    await deleteDiagram("a.mmd", { files });
    await pause();
    expect(diagram()).toBeUndefined();
    expect(state().tabs).toEqual([]);
    expect(files.contents.has("a.mmd")).toBe(false);
  });
});
