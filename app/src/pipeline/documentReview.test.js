import { DEFAULT_ENGINES } from "../domain/layout";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useDiagramStore, canAcceptReview } from "../stores/diagramStore";
import { applyFileChange } from "./fileWatch";
import { applySource } from "./applySource";
import { startDiskSync, whenWritten } from "./diskSync";
import { openProject } from "./openProject";
import { drafts, startRecovery } from "./recovery";
import {
  acceptChange,
  acceptReview,
  rejectChange,
  rejectReview,
  startReviewDiff,
} from "./review";
import { memoryFiles } from "../test/memoryFiles";
import { mermaidBridge } from "./mermaidBridge";
import { patched, readView } from "./documents";
import { editSource } from "./editSource";
import { runPipeline } from "./runPipeline";

const path = "ship.mmd";
const base = "flowchart LR\n    A[Orders]\n    B[Ledger]\n    A --> B\n";
const project = "reef-fixture";
const state = useDiagramStore.getState;
const diagram = (name = path) => state().diagrams[name];
let files, stops;
const external = async (source, name = path) => {
  const change = {
    kind: source === null ? "removed" : "changed",
    path: name,
    source,
  };
  files.changeOutside(change);
  await applyFileChange(change);
};
beforeEach(async () => {
  sessionStorage.clear();
  useDiagramStore.setState({ projectStatus: "opening", diagrams: {} });
  files = memoryFiles({ path: "/diagrams", files: [{ path, source: base }] });
  const read = files.read;
  files.read = async () => ({ ...(await read()), project });
  stops = [startReviewDiff(), startRecovery()];
  await openProject({ files });
  state().openDiagram(path);
  expect(diagram().status).toBe("ready");
});
afterEach(() => stops.forEach((stop) => stop()));

it("compares both edits with one base, preserving human source when accepting independent changes", async () => {
  const agent =
    base.replace("Orders", "Shop").replace("Ledger", "Store") +
    "    %% daily\n";
  await external(agent);
  const mine = base.replace("Orders", "Human") + "    %% keep\n";
  await applySource(path, mine);
  await acceptReview(path);
  expect(diagram().text).toBe(
    mine
      .replace("Ledger", "Store")
      .replace("    %% keep", "    %% daily\n    %% keep"),
  );
  expect(diagram().review.changes.map((c) => c.id)).toEqual(["node:A"]);
  await rejectReview(path);
  stops.push(startDiskSync({ files }));
  await whenWritten(path);
  expect(files.contents.get(path)).toBe(diagram().text);
});

it("retains a decision and draft across reload and an unrelated write, reopening an edited proposal", async () => {
  const agent = base.replace("Orders", "Shop") + "    %% links\n";
  await external(agent);
  await rejectChange(path, { kind: "node", id: "A" });
  await applySource(path, base.replace("Ledger", "My ledger"));
  expect(drafts(project)[path].draft[path]).toContain("My ledger");
  await openProject({ files });
  expect(diagram().text).toContain("My ledger");
  await external(agent + "    C[New]\n");
  expect(diagram().review.changes.some((c) => c.id === "node:A")).toBe(false);
  await external(agent.replace("Shop", "Shop 2") + "    C[New]\n");
  expect(diagram().review.changes.some((c) => c.id === "node:A")).toBe(true);
});

it("retains a final rejection through a stale save and never accepts that change on retry", async () => {
  const agent = base.replace("Orders", "Shop");
  await external(agent);
  await rejectReview(path);
  files.contents.set(path, agent + "    %% changed again\n");
  files.save = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error("stale"), { status: 409 }))
    .mockImplementation(async (_expected, [entry]) =>
      files.contents.set(path, entry.text),
    );
  stops.push(startDiskSync({ files }));
  await whenWritten(path);
  expect(diagram().review.changes.map((c) => c.id)).not.toContain("node:A");
  await acceptReview(path);
  await whenWritten(path);
  expect(files.contents.get(path)).toBe(base + "    %% changed again\n");
  expect(drafts(project)).toEqual({});
});

it("keeps the previous view during a broken incoming revision and accepts the repaired comment", async () => {
  await external(base + "    %% revision one\n");
  const graph = diagram().review.diff.graph;
  await external("flowchart LR\n    A[");
  expect(diagram().review.lastGood.diff.graph).toBe(graph);
  expect(canAcceptReview(diagram())).toBe(false);
  const fixed = base + "    %% revision two\n";
  await external(fixed);
  await acceptReview(path);
  expect(diagram().text).toBe(fixed);
});

it("does not resurrect a withdrawn addition or make an empty file when rejecting an addition", async () => {
  const name = "new.mmd";
  await external(base, name);
  expect(diagram(name).review.added).toBe(true);
  await external(null, name);
  expect(diagram(name)).toBeUndefined();
  await external(base, name);
  stops.push(startDiskSync({ files }));
  await rejectChange(name, diagram(name).review.changes[0]);
  await whenWritten(name);
  expect(files.contents.has(name)).toBe(false);
  await external(base, name);
  await acceptReview(name);
  expect(diagram(name).text).toEqual(base);
});

it("asks about deletion versus an edit and a new dependent edge", async () => {
  await external("flowchart LR\n    A[Orders]\n");
  const mine = base + "    C --> B\n";
  await applySource(path, mine);
  await acceptReview(path);
  expect(diagram().review.changes.some((c) => c.conflicts.length)).toBe(true);
  expect(diagram().text).toBe(mine);
  await external(null);
  await acceptReview(path);
  expect(diagram().text).toBe(mine);
  await acceptChange(path, diagram().review.changes[0]);
  expect(diagram()).toBeUndefined();
});

it("reviews parallel Mermaid relations independently and preserves order, newlines and draft comments", async () => {
  const bridge = mermaidBridge(path);
  const before = {
    [path]: "flowchart LR\r\n A -->|read| B\r\n A -->|write| B\r\n C[Box]\r\n",
  };
  const after = {
    [path]:
      "flowchart LR\r\n A -->|append| B\r\n %% after append\r\n A -->|scan| B\r\n C[Node]\r\n",
  };
  const into = { [path]: "%% mine\r\n" + before[path] };
  const changes = await bridge.diff({ before, after });
  expect(
    changes.filter((c) => c.id.startsWith("edge:")).map((c) => c.parts.length),
  ).toEqual([1, 1]);
  const result = await bridge.apply({
    base: before,
    from: after,
    into,
    changes,
  });
  expect(patched(into, result)[path]).toBe("%% mine\r\n" + after[path]);
});

it("applies the same layout and structural diagnostics to every bridge", async () => {
  const mermaid = mermaidBridge(path);
  const files = { [path]: base };
  const { graph } = await mermaid.graph({ files });
  const model = {
    ...mermaid,
    graph: async () => ({
      type: "Model",
      graph: { ...graph, can: { stableIds: true } },
    }),
  };
  for (const bridge of [mermaid, model]) {
    const run = (bridge) =>
      runPipeline(editSource, {
        source: base,
        preferredEngines: DEFAULT_ENGINES,
        parse: () => readView(bridge, files),
      });
    const ready = await run(bridge);
    expect(ready.positioned.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    const invalid = {
      ...bridge,
      graph: async (args) => {
        const { type, graph: g } = await bridge.graph(args);
        return {
          type,
          graph: {
            ...g,
            nodes: [g.nodes[0], g.nodes[0]],
            edges: [...g.edges, ...g.edges],
          },
        };
      },
    };
    const { error } = await run(invalid);
    expect(error.message).toMatch(/Duplicate node A/);
    expect(error.message).toMatch(/Missing endpoint B/);
    expect(error.message).toMatch(/Duplicate edge/);
  }
});

it("never restores an earlier acceptance after a human deliberately undoes it", async () => {
  await external(base.replace("Orders", "Shop").replace("Ledger", "Store"));
  await acceptChange(path, { kind: "node", id: "A" });
  expect(diagram().text).toContain("Shop");
  await applySource(path, base);
  await acceptReview(path);
  expect(diagram().text).toBe(base.replace("Ledger", "Store"));
});

it("persists only authored inputs when a workspace is under review", () => {
  const readOnly = { "derived.c4": { reason: "Refreshed by sync" } };
  const doc = {
    id: "model",
    paths: ["model.c4", "derived.c4"],
    readOnly,
    can: { views: true },
  };
  const base = { "model.c4": "one", "derived.c4": "private generated content" };
  const draft = { ...base, "model.c4": "two" };
  state().setProject(
    "/model",
    [
      {
        path: "model",
        source: draft,
        state: {
          document: doc,
          diskText: base,
          review: { base, decisions: {}, deciding: true },
        },
      },
    ],
    project,
  );
  expect(drafts(project).model).toMatchObject({
    base: { "model.c4": "one" },
    draft: { "model.c4": "two" },
  });
  expect(JSON.stringify(drafts(project))).not.toContain("derived.c4");
});

it("tracks the other endpoint of a relation grouped with a newly drawn node", async () => {
  await external("flowchart LR\n    A[Orders]\n");
  const mine = base + "    C[New]\n    C --> B\n";
  await applySource(path, mine);
  await acceptReview(path);
  expect(
    diagram()
      .review.changes.find((c) => c.id === "node:B")
      .conflicts.some((c) => c.id === "node:C"),
  ).toBe(true);
  expect(diagram().text).toBe(mine);
});

it("retries a short save lock without waiting for another human edit", async () => {
  const write = vi.spyOn(files, "write").mockRejectedValueOnce(
    Object.assign(new Error("Another editor is saving this project"), {
      status: 409,
    }),
  );
  stops.push(startDiskSync({ files }));
  const mine = base.replace("Orders", "Human");
  await applySource(path, mine);
  await whenWritten(path);
  expect(write).toHaveBeenCalledTimes(2);
  expect(files.contents.get(path)).toBe(mine);
  expect(diagram().error).toBeFalsy();
});

it("ignores an old canvas decision after a new revision replaces the proposal", async () => {
  await external(base.replace("Orders", "First"));
  const stale = diagram().review.diff.actions.get("node:A");
  expect(stale).toBeDefined();
  await external(base.replace("Orders", "Second"));
  await rejectChange(path, stale);
  expect(diagram().review.changes.map((c) => c.id)).toEqual(["node:A"]);
  await acceptReview(path);
  expect(diagram().text).toBe(base.replace("Orders", "Second"));
});
