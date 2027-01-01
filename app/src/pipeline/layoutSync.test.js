// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ENGINES } from "../domain/layout";
import { useConfigStore } from "../stores/configStore";
import { useDiagramStore } from "../stores/diagramStore";
import { heldTala } from "../test/standInTala";
import { applyGraphEdit } from "./applyGraphEdit";
import { applySource } from "./applySource";
import { serverPrograms, setLayoutPrograms } from "./layoutPrograms";
import { startLayoutSync } from "./layoutSync";
import { renameDiagram } from "./renameDiagram";

const TEXT = "flowchart TD\n    A[Alpha]\n    B[Beta]\n";

// Stands in for Mermaid's parser, which needs a DOM. It reads node lines like "    A[Alpha]" from
// flowchart text, and fails on any other text.
async function parse(source) {
  if (!source.startsWith("flowchart"))
    return { type: null, graphModel: null, error: "not a flowchart" };
  const nodes = [...source.matchAll(/^ {4}(\w+)\[([^\]]*)\]$/gm)].map(
    ([, id, label]) => ({ id, label, type: "Process", role: "Process" }),
  );
  return {
    type: "Flowchart",
    graphModel: { nodes, edges: [], classDefs: [] },
    error: null,
  };
}

const diagram = (tab = "a.mmd") => useDiagramStore.getState().diagrams[tab];
const engineOf = (tab) => diagram(tab).positioned.engine;
const setLabel = (id, label) =>
  applyGraphEdit("a.mmd", { kind: "setNodeLabel", node: id, label }, { parse });

const pick = (plain) =>
  useConfigStore.getState().setLayoutEngines({ ...DEFAULT_ENGINES, plain });

let tala;
let stopSync;

beforeEach(async () => {
  tala = heldTala();
  setLayoutPrograms(tala.programs);
  useConfigStore.setState({ layoutEngines: DEFAULT_ENGINES });
  useDiagramStore.getState().setProject("/work", [
    { path: "a.mmd", source: TEXT },
    {
      path: "b.mmd",
      source: TEXT.replace("Beta", "A label that takes more room"),
    },
  ]);
  useDiagramStore.setState({ tabs: ["a.mmd", "b.mmd"], activeTab: "a.mmd" });
  await applySource("a.mmd", diagram("a.mmd").text, { parse });
  await applySource("b.mmd", diagram("b.mmd").text, { parse });
  stopSync = startLayoutSync({ parse });
});

afterEach(() => {
  stopSync();
  setLayoutPrograms(serverPrograms);
  useConfigStore.setState({ layoutEngines: DEFAULT_ENGINES });
});

describe("picking another layout engine", () => {
  it("lays out the diagram that is shown, and another one when it is opened", async () => {
    pick("tala");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(1));
    // The old layout stays until the new one is there.
    expect(engineOf("a.mmd")).toBe("dagre");
    tala.runs[0].finish();
    await vi.waitFor(() => expect(engineOf("a.mmd")).toBe("tala"));
    expect(engineOf("b.mmd")).toBe("dagre");
    expect(tala.runs).toHaveLength(1);

    useDiagramStore.getState().setActiveTab("b.mmd");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(2));
    tala.runs[1].finish();
    await vi.waitFor(() => expect(engineOf("b.mmd")).toBe("tala"));
  });

  it("stops the layout that runs when the first engine is picked again", async () => {
    pick("tala");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(1));
    pick("dagre");
    await applySource("a.mmd", TEXT, { parse });
    expect(tala.runs[0].signal.aborted).toBe(true);
    expect(engineOf("a.mmd")).toBe("dagre");
  });

  it("keeps the error and the last diagram of text that doesn't parse", async () => {
    await applySource("a.mmd", "oops", { parse });
    const { graph } = diagram();
    pick("tala");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(diagram()).toMatchObject({
      graph,
      text: "oops",
      error: { kind: "parse", message: "not a flowchart" },
    });
    expect(tala.runs).toHaveLength(0);
  });

  it("falls back to Dagre with the reason when TALA fails, and doesn't keep trying", async () => {
    pick("tala");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(1));
    tala.runs[0].fail("It broke.");
    await vi.waitFor(() => expect(diagram().error).toBeTruthy());
    expect(diagram().error).toEqual({
      kind: "layout",
      message: "TALA can't lay this diagram out, so Dagre did. It broke.",
    });
    expect(diagram().positioned.nodes).toHaveLength(2);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(tala.runs).toHaveLength(1);
  });
});

describe("a diagram that names its own layout engine", () => {
  // Stands in for Mermaid's parser with a mindmap of two ideas.
  const parseMindmap = async () => ({
    type: "Mindmap",
    graphModel: {
      nodes: ["root", "idea"].map((id) => ({ id, label: id, type: "Plain" })),
      edges: [{ id: "B", source: "root", target: "idea", relation: "branch" }],
      layoutStyle: "radial",
    },
    error: null,
  });
  const pickStyled = (styled) =>
    useConfigStore.getState().setLayoutEngines({ plain: "dagre", styled });

  beforeEach(async () => {
    stopSync();
    await applySource("a.mmd", "mindmap", { parse: parseMindmap });
    stopSync = startLayoutSync({ parse: parseMindmap });
  });

  it("keeps it when another engine is picked for the other diagrams", async () => {
    expect(engineOf("a.mmd")).toBe("radial");
    pick("tala");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(engineOf("a.mmd")).toBe("radial");
    expect(tala.runs).toHaveLength(0);
  });

  it("is laid out with the engine that is picked for it", async () => {
    for (const name of ["tidy-tree", "dagre", "radial"]) {
      pickStyled(name);
      await vi.waitFor(() => expect(engineOf("a.mmd")).toBe(name));
    }
  });

  it("falls back to its own engine when TALA fails", async () => {
    pickStyled("tala");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(1));
    tala.runs[0].fail("It broke.");
    await vi.waitFor(() => expect(diagram().error).toBeTruthy());
    expect(diagram().error.message).toBe(
      "TALA can't lay this diagram out, so Radial did. It broke.",
    );
    expect(diagram().positioned.edgeCurve).toBe("linear");
  });
});

describe("editing while a layout runs", () => {
  beforeEach(async () => {
    pick("tala");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(1));
    tala.runs[0].finish();
    await vi.waitFor(() => expect(engineOf("a.mmd")).toBe("tala"));
  });

  it("makes a second edit on top of the first, and only lays the result out", async () => {
    const first = setLabel("A", "A much longer label");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(2));
    const second = setLabel("B", "Another much longer label");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(3));
    expect(tala.runs[1].signal.aborted).toBe(true);
    tala.runs[2].finish();
    await Promise.all([first, second]);
    expect(diagram().graph.nodes.map((n) => n.label)).toEqual([
      "A much longer label",
      "Another much longer label",
    ]);
  });

  it("keeps an edit that TALA can't lay out", async () => {
    const edit = setLabel("A", "A much longer label");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(2));
    tala.runs[1].fail("It broke.");
    await edit;
    expect(diagram().text).toContain("A much longer label");
    expect(diagram().error.kind).toBe("layout");
  });

  it("takes the edit along when the diagram is renamed", async () => {
    const files = { move: async () => {}, rename: async () => {} };
    const edit = setLabel("A", "A much longer label");
    await vi.waitFor(() => expect(tala.runs).toHaveLength(2));
    const renamed = renameDiagram("a.mmd", "c.mmd", { files, parse });
    await vi.waitFor(() => expect(tala.runs).toHaveLength(3));
    tala.runs[2].finish();
    await renamed;
    tala.runs[1].finish();
    await edit;
    expect(diagram("c.mmd").text).toContain("A much longer label");
    expect(diagram("a.mmd")).toBe(undefined);
  });
});
