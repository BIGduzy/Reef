import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  addDiagram,
  commitSource,
  readDiagram,
  renderApp,
  restoreStores,
  sampleFiles,
  snapshotStores,
  useDiagramStore,
  waitForStartup,
} from "../harness";

const path = "line-review.mmd";
const flow = "flowchart LR\n    A[a]\n    B[b]\n    C[c]\n    A --> B\n";
const classes = "classDiagram\n    class Order\n    Order : +id\n";
let app, snapshot;
const find = (selector) => app.container.querySelector(selector);
const all = (selector) => [...app.container.querySelectorAll(selector)];
const rows = () => all(".cm-diff-incoming-line");
const row = (text) => rows().find((el) => el.textContent.includes(text));
const click = (text, action) =>
  fireEvent.click(row(text).querySelector(".source-diff-" + action));
const ready = () =>
  waitFor(() => {
    expect(find(".review-accept")?.disabled).toBe(false);
    expect(find(".review-accept").textContent).toBe("Accept all");
  });
const done = (expected) =>
  waitFor(() => {
    expect(find(".review-bar")).toBeNull();
    expect(readDiagram(path).source).toBe(expected);
    expect(sampleFiles.contents.get(path)).toBe(expected);
  });

async function review(before, source) {
  sampleFiles.contents.set(path, before);
  await addDiagram(path, before);
  act(() => useDiagramStore.getState().setActiveTab(path));
  app = renderApp();
  act(() => sampleFiles.changeOutside({ kind: "changed", path, source }));
  await waitFor(() => expect(rows().length).toBeGreaterThan(0));
  await ready();
}

beforeAll(async () => {
  await waitForStartup();
  snapshot = snapshotStores();
});
beforeEach(() => restoreStores(snapshot));
afterEach(() => vi.restoreAllMocks());

const pairs = [
  ["node and its arrow", flow, "    D[d]\n", "    A --> D\n"],
  ["parallel arrows", flow, "    A -->|one| B\n", "    A -->|two| B\n"],
  ["class members", classes, "    Order : +total()\n", "    Order : +paid()\n"],
];

it.each(pairs)(
  "accepts only the first line of %s, leaving the other conflict-free",
  async (_, base, first, second) => {
    const disk = base + first + second;
    await review(base, disk);
    click(first.trim(), "accept");
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
      expect(row(second.trim())).toBeDefined();
      expect(readDiagram(path).source).toBe(base + first);
    });
    await ready();
    expect(sampleFiles.contents.get(path)).toBe(disk);
    fireEvent.click(find(".review-accept"));
    await done(disk);
  },
);

it.each(pairs)(
  "rejects only the second line of %s without saving early",
  async (_, base, first, second) => {
    const disk = base + first + second;
    await review(base, disk);
    click(second.trim(), "reject");
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
      expect(row(first.trim())).toBeDefined();
    });
    await ready();
    expect(readDiagram(path).source).toBe(base);
    expect(sampleFiles.contents.get(path)).toBe(disk);
    fireEvent.click(find(".review-accept"));
    await done(base + first);
  },
);

it.each([
  ["A --> B", "A --> C"],
  ["C[c]", "D[d]"],
])(
  "rejects a replacement of %s even though its statement key changed",
  async (from, to) => {
    await review(flow, flow.replace(from, to));
    click(to, "reject");
    await done(flow);
  },
);

it("keeps the other line controls through a temporarily incomplete subgraph", async () => {
  const other = "    Other[Other]\n";
  const inner = "        Inner[Inner]\n";
  await review(
    flow,
    flow + other + "    subgraph Box [Box]\n" + inner + "    end\n",
  );
  click("subgraph Box", "reject");
  await waitFor(() => {
    expect(row("subgraph Box")).toBeUndefined();
    expect(row("end")).toBeDefined();
    expect(find(".review-problems")).not.toBeNull();
    expect(find(".review-accept").disabled).toBe(true);
  });
  click("end", "reject");
  await ready();
  expect(rows()).toHaveLength(2);
  fireEvent.click(find(".review-accept"));
  await done(flow + other + inner);
});

it("keeps human-only lines out of the incoming choices and preserves them on acceptance", async () => {
  const agent = "    D[Incoming]\n";
  await review(flow, flow + agent);
  const draft = flow.replace("A[a]", "A[Mine]") + "    %% mine\n";
  await commitSource(path, draft);
  await ready();
  expect(rows()).toHaveLength(1);
  expect(row("A[a]")).toBeUndefined();
  expect(row("Remove")).toBeUndefined();
  click("D[Incoming]", "accept");
  await done(draft.replace("    %% mine", agent + "    %% mine"));
});

it("accepts the second line first and preserves CRLF and original order", async () => {
  const base = flow.replaceAll("\n", "\r\n");
  const one = "    A -->|one| B\r\n";
  const two = "    A -->|two| B\r\n";
  await review(base, base + one + two);
  click("|two|", "accept");
  await waitFor(() => expect(readDiagram(path).source).toBe(base + two));
  await ready();
  click("|one|", "accept");
  await done(base + one + two);
});

it("rejects one relabelled parallel arrow directly on the canvas", async () => {
  const { observe } = ResizeObserver.prototype;
  vi.spyOn(ResizeObserver.prototype, "observe").mockImplementation(
    function (target) {
      queueMicrotask(() => observe.call(this, target));
    },
  );
  const base = flow + "    A -->|read| B\n    A -->|write| B\n";
  await review(base, base.replace("read", "scan").replace("write", "append"));
  const label = (text) =>
    all(".review-pane .relation-edge-label").find((el) =>
      el.textContent.includes(text),
    );
  await waitFor(() =>
    expect(label("scan")?.querySelector(".diff-reject")).toBeTruthy(),
  );
  fireEvent.click(label("scan").querySelector(".diff-reject"));
  await waitFor(() => {
    expect(row("|scan|")).toBeUndefined();
    expect(row("|append|")).toBeDefined();
    expect(label("append")?.querySelector(".diff-accept")).toBeTruthy();
  });
  fireEvent.click(label("append").querySelector(".diff-accept"));
  await done(base.replace("write", "append"));
});

it("keeps a new declaration independent from an adjacent reconnection", async () => {
  const declaration = "    D[New]\n";
  const disk = flow.replace("    A --> B", declaration + "    A --> C");
  await review(flow, disk);
  click("D[New]", "accept");
  await waitFor(() =>
    expect(readDiagram(path).source).toBe(
      flow.replace("    A --> B", declaration + "    A --> B"),
    ),
  );
  await ready();
  click("A --> C", "reject");
  await done(flow.replace("    A --> B", declaration + "    A --> B"));
});

it("inserts a separate line when the draft lacks a final newline", async () => {
  const base = flow.trimEnd();
  await review(base, flow + "    D[New]\n    E[Other]");
  click("E[Other]", "accept");
  await waitFor(() =>
    expect(readDiagram(path).source).toBe(flow + "    E[Other]"),
  );
  await ready();
  click("D[New]", "reject");
  await done(flow + "    E[Other]");
});

it("rejects all changed tokens in the selected source row and no other row", async () => {
  const base = "flowchart LR\n    A[Orders] -->|read| B[Ledger]\n";
  const additional = "    C[Other]\n";
  await review(
    base,
    base.replace("Orders", "Shop").replace("read", "scan") + additional,
  );
  expect(rows()).toHaveLength(2);
  click("Shop", "reject");
  await waitFor(() => expect(rows()).toHaveLength(1));
  await ready();
  expect(row("C[Other]")).toBeDefined();
  fireEvent.click(find(".review-accept"));
  await done(base + additional);
});

it("accepts remaining labels on a chain without replacing an independently edited label", async () => {
  const base = "flowchart LR\n    A[Orders] -->|read| B[Ledger]\n";
  const disk = base.replace("Ledger", "Accounts").replace("read", "scan");
  await review(base, disk);
  await commitSource(path, base.replace("Orders", "My shop"));
  await waitFor(() =>
    expect(row("Accounts")?.textContent).toContain("My shop"),
  );
  await ready();
  click("Accounts", "accept");
  await done(disk.replace("Orders", "My shop"));
});

it("reviews a changed C4 title on the canvas independently of other source lines", async () => {
  const base = 'C4Context\n    title Old map\n    System(a, "Shop")\n';
  const after = base.replace("Old map", "New map").replace("Shop", "Store");
  await review(base, after);
  const title = () => find(".diagram-title-diff");
  await waitFor(() =>
    expect(title()?.querySelector("del")?.textContent).toBe("Old map"),
  );
  expect(title().querySelector("ins").textContent).toBe("New map");
  fireEvent.click(title().querySelector(".diff-reject"));
  await waitFor(() => expect(title()).toBeNull());
  await ready();
  expect(row("New map")).toBeUndefined();
  click("Store", "accept");
  await done(base.replace("Shop", "Store"));
});
