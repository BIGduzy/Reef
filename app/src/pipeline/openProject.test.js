// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { useDiagramStore } from "../stores/diagramStore";
import { openProject } from "./openProject";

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

// Stand-in for Mermaid's parser. "nodes A B" parses to a flowchart with those nodes, anything else
// fails.
async function parse(source) {
  if (source.startsWith("nodes "))
    return {
      type: "Flowchart",
      graphModel: graphOf(...source.slice(6).trim().split(" ")),
      error: null,
    };
  return { type: null, graphModel: null, error: `bad: ${source}` };
}

const PROJECT = {
  path: "~/work/docs",
  files: [
    { path: "a.mmd", source: "nodes A" },
    { path: "b.mmd", source: "oops" },
    { path: "flows/c.mmd", source: "nodes C D" },
  ],
};

const state = () => useDiagramStore.getState();

beforeEach(() => {
  useDiagramStore.setState({
    projectPath: "",
    projectStatus: "opening",
    projectError: null,
    directories: [],
    activeDirectory: "",
    tabs: [],
    activeTab: null,
    diagrams: {},
  });
});

describe("opening the working directory", () => {
  it("opens every diagram file in a tab and shows the first directory", async () => {
    await openProject({ read: async () => PROJECT, parse });
    expect(state()).toMatchObject({
      projectPath: "~/work/docs",
      projectStatus: "open",
      directories: ["", "flows"],
      activeDirectory: "",
      tabs: ["a.mmd", "b.mmd", "flows/c.mmd"],
      activeTab: "a.mmd",
    });
  });

  it("applies the source of every diagram", async () => {
    await openProject({ read: async () => PROJECT, parse });
    expect(state().diagrams["a.mmd"]).toMatchObject({
      status: "ready",
      source: "nodes A",
      isSyncedWithDisk: true,
    });
    expect(state().diagrams["flows/c.mmd"].graph.nodes).toHaveLength(2);
    expect(state().diagrams["b.mmd"]).toMatchObject({ status: "failed" });
    expect(state().diagrams["b.mmd"].error.source).toBe("oops");
  });

  it("records the error when the working directory can't be read", async () => {
    await openProject({
      read: async () => {
        throw new Error("no such directory");
      },
      parse,
    });
    expect(state()).toMatchObject({
      projectStatus: "failed",
      projectError: "no such directory",
      tabs: [],
    });
  });
});

describe("directories", () => {
  beforeEach(() => openProject({ read: async () => PROJECT, parse }));

  it("showing a directory makes its first diagram active", () => {
    state().setActiveDirectory("flows");
    expect(state()).toMatchObject({
      activeDirectory: "flows",
      activeTab: "flows/c.mmd",
    });
  });

  it("closing the active tab activates the first other tab of the same directory", () => {
    state().setActiveTab("b.mmd");
    state().closeTab("b.mmd");
    expect(state().activeTab).toBe("a.mmd");
    state().closeTab("a.mmd");
    expect(state().activeTab).toBe(null);
  });

  it("a new diagram is added to the active directory and isn't synced with disk", () => {
    state().setActiveDirectory("flows");
    const name = state().newDiagram();
    expect(name).toMatch(/^flows\/untitled-\d+\.mmd$/);
    expect(state().diagrams[name].isSyncedWithDisk).toBe(false);
  });

  it("renaming a tab keeps it in its directory", () => {
    state().renameTab("flows/c.mmd", "Steps");
    expect(state().tabs).toContain("flows/Steps.mmd");
  });
});
