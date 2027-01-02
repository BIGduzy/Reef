import { afterEach, expect, it } from "vitest";
import { canAcceptReview, useDiagramStore } from "../stores/diagramStore";
import { memoryFiles } from "../test/memoryFiles";
import { applyFileChange } from "./fileWatch";
import { defaultParse } from "./mermaidBridge";
import { openProject } from "./openProject";
import {
  acceptChange,
  acceptReview,
  rejectChange,
  startReviewDiff,
} from "./review";

const path = "orders.mmd";
const flow = "flowchart LR\n";
const nodes = flow + "    A[Orders]\n    B[Ledger]\n    C[Store]\n";
const c4 =
  'C4Context\n    Person(a, "User")\n    System(b, "Shop")\n    Rel(a, b, "Uses")\n';
const state = useDiagramStore.getState;
const diagram = () => state().diagrams[path];
const review = () => diagram().review;
const incoming = (source) => applyFileChange({ kind: "changed", path, source });
let stop;
async function open(source, parse) {
  const files = memoryFiles({ path: "/diagrams", files: [{ path, source }] });
  await openProject({ files, parse });
  state().openDiagram(path);
  stop = startReviewDiff();
}
afterEach(() => stop?.());

it.each([
  [
    "inline node",
    flow + "    A[Orders] --> B[Ledger]\n",
    "Orders",
    "Shop",
    ["node:A"],
  ],
  [
    "inline endpoint",
    flow + "    A --> B\n",
    "A --> B",
    "A --> C[Shop]",
    ["node:C", "node:B", "edge:L_A_C_0", "edge:removed:L_A_B_0"],
  ],
  [
    "last node of a chain",
    flow + "    A[One] --> B[Two] --> C[Three]\n",
    "Three",
    "Changed",
    ["node:C"],
  ],
  [
    "second arrow of a chain",
    flow + "    A -->|x| B -->|y| C\n",
    "|y|",
    "|z|",
    ["edge:L_B_C_0"],
  ],
  [
    "grouped source",
    flow + "    A & B --> C\n",
    "A & B",
    "A & B & D",
    ["node:D", "edge:L_D_C_0"],
  ],
  [
    "grouped class",
    nodes + "    classDef hot fill:#f00\n    class A hot\n",
    "A hot",
    "A,B hot",
    ["node:B"],
  ],
  [
    "class body",
    "classDiagram\n    class Order {\n        +id\n    }\n",
    "+id",
    "+id\n        +total()",
    ["node:Order"],
  ],
  ["C4 element", c4, "User", "Buyer", ["node:a"]],
  ["C4 relation", c4, "Uses", "Buys", ["edge:Rel_a_b_0"]],
  [
    "reconnection",
    nodes + "    A --> B\n",
    "A --> B",
    "A --> C",
    ["edge:removed:L_A_B_0", "edge:L_A_C_0"],
  ],
])(
  "links the %s to its own line and preserves a separate comment",
  async (_, base, from, to, keys) => {
    await open(base);
    const extra = "    %% independent\n";
    await incoming(base.replace(from, to) + extra);
    const { diff } = review();
    for (const key of keys) {
      const [kind, ...id] = key.split(":");
      expect(diff.marks[kind + "s"].has(id.join(":")), key).toBe(true);
      expect(diff.actions.get(key)?.op.after, key).toContain(
        to.split("\n").at(-1),
      );
    }
    await rejectChange(path, diff.actions.get(keys[0]));
    expect(review().incoming.text).toBe(base + extra);
    await acceptReview(path);
    expect(diagram().text).toBe(base + extra);
  },
);

it("keeps each relabelled parallel arrow actionable and retains its own decision", async () => {
  const base = nodes + "    A -->|read| B\n    A -->|write| B\n";
  const changed = base.replace("read", "scan").replace("write", "append");
  await open(base);
  await incoming(changed);
  const [first, second] = review().incoming.graph.edges;
  const action = (edge) => review().diff.actions.get("edge:" + edge.id);
  expect(action(first).id).not.toBe(action(second).id);
  await rejectChange(path, { kind: "edge", id: first.id });
  expect(review().incoming.text).toBe(base.replace("write", "append"));
  expect(action(second).op.after).toContain("append");
  await incoming(changed + "    %% latest\n");
  expect(review().incoming.text).not.toContain("scan");
  await acceptChange(path, action(second));
  expect(diagram().text).toBe(base.replace("write", "append"));
  expect(review().changes.map((c) => c.op.after)).toEqual(["    %% latest\n"]);
});

it("rebinds the remaining parallel arrow after the parser renumbers it", async () => {
  await open(nodes);
  const one = "    A -->|first| B\n";
  const two = "    A -->|second| B\n";
  await incoming(nodes + one + two);
  const first = review().incoming.graph.edges[0].id;
  await rejectChange(path, { kind: "edge", id: first });
  expect(review().incoming.text).toBe(nodes + two);
  expect(review().diff.actions.get("edge:" + first).op.after).toBe(two);
  await acceptChange(path, { kind: "edge", id: first });
  expect(diagram().text).toBe(nodes + two);
  expect(review()).toBeNull();
});

it("drops a canvas rejection overtaken by a newer disk change", async () => {
  const parsing = Promise.withResolvers();
  const hold = Promise.withResolvers();
  const projected = nodes + "    E[Other]\n";
  await open(nodes, async (source) => {
    if (source === projected) {
      parsing.resolve();
      await hold.promise;
    }
    return defaultParse(source);
  });
  await incoming(nodes + "    D[Draft]\n    E[Other]\n");
  const old = review().diff;
  const pending = rejectChange(path, { kind: "node", id: "D" });
  await parsing.promise;
  expect(canAcceptReview(diagram())).toBe(false);
  expect(review().diff).toBe(old);
  const newest = nodes + "    D[Corrected]\n    F[Latest]\n";
  await incoming(newest);
  hold.resolve();
  await pending;
  expect(review().incoming.text).toBe(newest);
  expect(review().diff.actions.get("node:D").op.after).toContain("Corrected");
  expect(review().diff.actions.has("node:F")).toBe(true);
  expect(review().diff.actions.has("node:E")).toBe(false);
  expect(diagram().text).toBe(nodes);
});

it("reviews nodes and arrows on the same chained line independently", async () => {
  const base = flow + "    A[Orders] -->|read| B[Ledger] -->|write| C[Store]\n";
  const disk = base
    .replace("Orders", "Catalogue")
    .replace("write", "append")
    .replace("Store", "Mail");
  await open(base);
  await incoming(disk);
  const action = (key) => review().diff.actions.get(key);
  expect(action("node:A").id).not.toBe(action("node:C").id);
  expect(action("node:C").id).not.toBe(action("edge:L_B_C_0").id);
  await acceptChange(path, action("node:A"));
  expect(diagram().text).toBe(base.replace("Orders", "Catalogue"));
  expect(review().changes.every((c) => !c.conflicts.length)).toBe(true);
  await rejectChange(path, action("node:C"));
  expect(review().incoming.text).toBe(disk.replace("Mail", "Store"));
  await acceptChange(path, action("edge:L_B_C_0"));
  expect(diagram().text).toBe(disk.replace("Mail", "Store"));
  expect(review()).toBeNull();
});

it("reviews a moved and relabelled parallel arrow without adding a duplicate", async () => {
  const base = nodes + "    A -->|read| B\n    A -->|write| B\n";
  const moved = nodes + "    A -->|write| B\n    A -->|scan| B\n";
  await open(base);
  await incoming(moved + "    %% independent\n");
  const edge = review().incoming.graph.edges.find((e) => e.label === "scan");
  await acceptChange(path, { kind: "edge", id: edge.id });
  expect(diagram().text).toBe(moved);
  expect(review().changes.map((c) => c.op.after)).toEqual([
    "    %% independent\n",
  ]);
});
