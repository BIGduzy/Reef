// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { DagreAdapter } from "../domain/layout/DagreAdapter";
import { useDiagramStore } from "../stores/diagramStore";
import { applyAllSources, applySource } from "./applySource";
import { runPipeline, stop } from "./runPipeline";

const TAB = "a.mmd";
const graphOf = (...ids) => ({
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
});

// Stands in for Mermaid's parser, which needs a DOM. "nodes A B" parses to a flowchart with those
// nodes, "pie" parses to a pie chart without a graph, and any other text fails.
async function parse(source) {
  if (source.startsWith("nodes "))
    return {
      type: "Flowchart",
      graphModel: graphOf(...source.slice(6).split(" ")),
      error: null,
    };
  if (source === "pie") return { type: "Pie", graphModel: null, error: null };
  return { type: null, graphModel: null, error: `bad: ${source}` };
}

const diagram = () => useDiagramStore.getState().diagrams[TAB];

beforeEach(async () => {
  useDiagramStore.setState({
    diagrams: {
      [TAB]: {
        source: "",
        type: null,
        graph: null,
        positioned: null,
        error: null,
        isSourcePending: false,
        status: "loading",
      },
    },
  });
  await applySource(TAB, "nodes A B", { parse });
});

describe("runPipeline", () => {
  it("runs steps in order and returns the outcome of the first stop", async () => {
    const seen = [];
    const outcome = await runPipeline(
      [
        (ctx) => (seen.push("one"), { n: ctx.n + 1 }),
        (ctx) => stop({ stoppedAt: ctx.n }),
        () => seen.push("never"),
      ],
      { n: 1 },
    );
    expect(outcome).toEqual({ stoppedAt: 2 });
    expect(seen).toEqual(["one"]);
  });
});

describe("applySource", () => {
  it("on success writes source, type, graph and positioned together and clears the error", async () => {
    useDiagramStore
      .getState()
      .setDiagramError(TAB, { kind: "parse", message: "old" });
    await applySource(TAB, "nodes A B C", { parse });
    expect(diagram()).toMatchObject({
      source: "nodes A B C",
      type: "Flowchart",
      error: null,
    });
    expect(diagram().graph.nodes.map((n) => n.id)).toEqual(["A", "B", "C"]);
    expect(diagram().positioned.nodes.map((n) => n.id)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("on a parse error keeps the previous matched set and records the error with the failed text", async () => {
    const before = diagram();
    await applySource(TAB, "oops", { parse });
    expect(diagram()).toMatchObject({
      source: before.source,
      type: before.type,
      graph: before.graph,
      positioned: before.positioned,
    });
    expect(diagram().error).toEqual({
      kind: "parse",
      message: "bad: oops",
    });
    expect(diagram().text).toBe("oops");
  });

  it("on a layout error keeps the previous matched set and records the error with the failed text", async () => {
    const before = diagram();
    const layout = DagreAdapter.layout;
    DagreAdapter.layout = () => {
      throw new Error("no room");
    };
    try {
      await applySource(TAB, "nodes A Z", { parse });
    } finally {
      DagreAdapter.layout = layout;
    }
    expect(diagram()).toMatchObject({
      source: before.source,
      type: before.type,
      graph: before.graph,
      positioned: before.positioned,
    });
    expect(diagram().error).toEqual({
      kind: "layout",
      message: "no room",
    });
    expect(diagram().text).toBe("nodes A Z");
    expect(diagram().status).toBe("ready");
  });

  it("a diagram is loading until its first run finishes, then ready, or failed when that run failed", async () => {
    expect(diagram().status).toBe("ready");
    useDiagramStore.setState({
      diagrams: {
        [TAB]: {
          source: "",
          type: null,
          graph: null,
          positioned: null,
          error: null,
          isSourcePending: false,
          status: "loading",
        },
      },
    });
    await applySource(TAB, "oops", { parse });
    expect(diagram().status).toBe("failed");
    await applySource(TAB, "nodes A", { parse });
    expect(diagram()).toMatchObject({ status: "ready", error: null });
  });

  it("commits a type without a layout engine without a layout", async () => {
    await applySource(TAB, "pie", { parse });
    expect(diagram()).toMatchObject({
      source: "pie",
      type: "Pie",
      graph: null,
      positioned: null,
      error: null,
    });
  });

  it("with two overlapping runs for one tab, only the newer result is committed", async () => {
    let releaseSlow;
    const slowParse = (source) =>
      new Promise((resolve) => (releaseSlow = () => resolve(parse(source))));
    const older = applySource(TAB, "nodes OLD", { parse: slowParse });
    await applySource(TAB, "nodes NEW", { parse });
    releaseSlow();
    await older;
    expect(diagram().source).toBe("nodes NEW");
  });
});

describe("laying out again (layout engine or type changed)", () => {
  it("runs the latest text again: text that still fails keeps its error and the previous matched set", async () => {
    await applySource(TAB, "oops", { parse });
    const before = diagram();
    await applyAllSources({ parse });
    expect(diagram()).toMatchObject({
      source: "nodes A B",
      graph: before.graph,
      positioned: before.positioned,
    });
    expect(diagram().error).toEqual({
      kind: "parse",
      message: "bad: oops",
    });
    expect(diagram().text).toBe("oops");
  });

  it("runs the latest text again: text that parses is laid out and clears the error", async () => {
    await applyAllSources({ parse });
    expect(diagram()).toMatchObject({
      source: "nodes A B",
      error: null,
      status: "ready",
    });
    expect(diagram().positioned.nodes.map((n) => n.id)).toEqual(["A", "B"]);
  });

  it("lays the text out as another type: one that is not laid out commits without positions", async () => {
    await applySource(TAB, "nodes A B", { parse, type: "Sequence" });
    expect(diagram()).toMatchObject({
      source: "nodes A B",
      type: "Sequence",
      positioned: null,
      error: null,
    });
  });

  it("lays the text out as another type: a laid-out type without a graph is a layout error", async () => {
    await applySource(TAB, "pie", { parse });
    await applySource(TAB, "pie", { parse, type: "Flowchart" });
    expect(diagram()).toMatchObject({
      type: "Pie",
      graph: null,
      positioned: null,
      status: "ready",
    });
    expect(diagram().error).toEqual({
      kind: "layout",
      message: "This text isn't a Flowchart diagram",
    });
    expect(diagram().text).toBe("pie");
  });
});
