// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isSyncedWithDisk, useDiagramStore } from "../stores/diagramStore";
import { memoryFiles } from "../test/memoryFiles";
import { applySource } from "./applySource";
import { createDiagram } from "./createDiagram";
import { deleteDiagram } from "./deleteDiagram";
import { startDiskSync, whenWritten } from "./diskSync";
import { openProject, switchProject } from "./openProject";
import { renameDiagram } from "./renameDiagram";

const graphOf = (...ids) => ({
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
let files;

/**
 * Opens the project and every diagram in it, in tabs in the order of its files
 *
 * @returns {Promise<void>}
 */
async function openProjectInTabs() {
  await openProject({ files, parse });
  PROJECT.files.forEach((file) => state().openDiagram(file.path));
  state().setActiveTab(PROJECT.files[0].path);
}

beforeEach(() => {
  useDiagramStore.setState({
    projectPath: "",
    projectStatus: "opening",
    projectError: null,
    tabs: [],
    activeTab: null,
    diagrams: {},
  });
  files = memoryFiles(PROJECT);
});

describe("opening the working directory", () => {
  it("loads every diagram file without opening any in a tab", async () => {
    await openProject({ files, parse });
    expect(state()).toMatchObject({
      projectPath: "~/work/docs",
      projectStatus: "open",
      tabs: [],
      activeTab: null,
    });
    expect(Object.keys(state().diagrams)).toEqual([
      "a.mmd",
      "b.mmd",
      "flows/c.mmd",
    ]);
  });

  it("applies the text of every diagram file, which is what the file holds", async () => {
    await openProject({ files, parse });
    expect(state().diagrams["a.mmd"]).toMatchObject({
      status: "ready",
      source: "nodes A",
      text: "nodes A",
      diskText: "nodes A",
    });
    expect(isSyncedWithDisk(state().diagrams["a.mmd"])).toBe(true);
    expect(state().diagrams["flows/c.mmd"].graph.nodes).toHaveLength(2);
    expect(state().diagrams["b.mmd"]).toMatchObject({
      status: "failed",
      text: "oops",
    });
  });

  it("records the error when the working directory can't be read", async () => {
    await openProject({
      files: {
        read: async () => {
          throw new Error("no such directory");
        },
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

describe("switching to another folder", () => {
  it("closes the diagrams and tabs of the folder and loads the other one", async () => {
    await openProjectInTabs();
    await switchProject("~/work/other", {
      files: {
        open: async (path) => ({
          path,
          files: [{ path: "x.mmd", source: "nodes X" }],
        }),
      },
      parse,
    });
    expect(state()).toMatchObject({
      projectPath: "~/work/other",
      tabs: [],
      activeTab: null,
    });
    expect(Object.keys(state().diagrams)).toEqual(["x.mmd"]);
    expect(state().diagrams["x.mmd"].status).toBe("ready");
  });

  it("keeps the folder open when the other one can't be opened", async () => {
    await openProjectInTabs();
    await expect(switchProject("~/nowhere", { files, parse })).rejects.toThrow(
      "~/nowhere isn't a folder",
    );
    expect(state().projectPath).toBe("~/work/docs");
    expect(state().tabs).toHaveLength(3);
  });
});

describe("opening and closing tabs", () => {
  beforeEach(openProjectInTabs);

  it("closing the active tab keeps its diagram and activates the tab next to it", () => {
    state().setActiveTab("b.mmd");
    state().closeTab("b.mmd");
    expect(state().activeTab).toBe("flows/c.mmd");
    expect(state().diagrams["b.mmd"]).toBeTruthy();
    state().closeTab("flows/c.mmd");
    expect(state().activeTab).toBe("a.mmd");
    state().closeTab("a.mmd");
    expect(state().activeTab).toBe(null);
  });

  it("opening a closed diagram adds its tab at the end and makes it active", () => {
    state().closeTab("a.mmd");
    state().openDiagram("a.mmd");
    expect(state().tabs).toEqual(["b.mmd", "flows/c.mmd", "a.mmd"]);
    expect(state().activeTab).toBe("a.mmd");
    state().openDiagram("b.mmd");
    expect(state().tabs).toEqual(["b.mmd", "flows/c.mmd", "a.mmd"]);
    expect(state().activeTab).toBe("b.mmd");
  });
});

describe("creating a diagram", () => {
  beforeEach(openProjectInTabs);

  it("creates its file first, then opens it in a new tab next to the active diagram", async () => {
    state().setActiveTab("flows/c.mmd");
    const path = await createDiagram({ files, parse });
    expect(path).toBe("flows/untitled-1.mmd");
    expect(files.contents.get(path)).toBe(state().diagrams[path].text);
    expect(state()).toMatchObject({ activeTab: path, editingTab: path });
    expect(isSyncedWithDisk(state().diagrams[path])).toBe(true);
  });

  it("skips an untitled name that is taken on disk", async () => {
    files.contents.set("untitled-1.mmd", "pie");
    expect(await createDiagram({ files, parse })).toBe("untitled-2.mmd");
  });
});

describe("renaming a diagram", () => {
  beforeEach(openProjectInTabs);

  it("renames its file and tab to the path typed, relative to the working directory", async () => {
    await renameDiagram("flows/c.mmd", "flows/Steps", { files, parse });
    expect(state().tabs).toContain("flows/Steps.mmd");
    expect(files.contents.get("flows/Steps.mmd")).toBe("nodes C D");
    expect(files.contents.has("flows/c.mmd")).toBe(false);
    expect(state().diagrams["flows/Steps.mmd"].status).toBe("ready");
  });

  it("moves the diagram to another directory, also one that doesn't exist yet", async () => {
    await renameDiagram("a.mmd", " /use-cases//alpha.mmd ", { files, parse });
    expect(state().tabs).toContain("use-cases/alpha.mmd");
    expect(files.contents.get("use-cases/alpha.mmd")).toBe("nodes A");
    await renameDiagram("flows/c.mmd", "c", { files, parse });
    expect(state().tabs).toContain("c.mmd");
  });

  it("refuses a path with . or .. in it", async () => {
    await renameDiagram("a.mmd", "../outside", { files, parse });
    expect(state().tabs).toContain("a.mmd");
    expect(state().diagrams["a.mmd"].error).toEqual({
      kind: "write",
      message: "../outside isn't a valid path",
    });
  });

  it("keeps the name when the new name is blank, unchanged or taken, and says why when it's taken", async () => {
    await renameDiagram("a.mmd", "  ", { files, parse });
    await renameDiagram("a.mmd", "a", { files, parse });
    expect(state().diagrams["a.mmd"].error).toBe(null);
    await renameDiagram("a.mmd", "b", { files, parse });
    expect(state().tabs).toEqual(["a.mmd", "b.mmd", "flows/c.mmd"]);
    expect(state().diagrams["a.mmd"].error).toEqual({
      kind: "write",
      message: "b.mmd already exists",
    });
    expect(files.contents.get("b.mmd")).toBe("oops");
  });

  it("drops the result of a run that was still going and applies the text under the new name", async () => {
    const slowParse = (source) =>
      new Promise((resolve) => setTimeout(() => resolve(parse(source)), 20));
    const pending = applySource("a.mmd", "nodes A B", { parse: slowParse });
    await renameDiagram("a.mmd", "Alpha", { files, parse });
    await pending;
    expect(state().diagrams["a.mmd"]).toBeUndefined();
    expect(state().diagrams["Alpha.mmd"].graph.nodes).toHaveLength(2);
  });
});

describe("deleting a diagram", () => {
  beforeEach(openProjectInTabs);

  it("deletes its file, its tab and the diagram, and activates the tab next to it", async () => {
    state().setActiveTab("b.mmd");
    await deleteDiagram("b.mmd", { files });
    expect(files.contents.has("b.mmd")).toBe(false);
    expect(state().tabs).toEqual(["a.mmd", "flows/c.mmd"]);
    expect(state().diagrams["b.mmd"]).toBeUndefined();
    expect(state().activeTab).toBe("flows/c.mmd");
  });

  it("keeps the diagram and gives it the error when the file can't be deleted", async () => {
    files.remove = async () => {
      throw new Error("permission denied");
    };
    await deleteDiagram("a.mmd", { files });
    expect(state().tabs).toContain("a.mmd");
    expect(state().diagrams["a.mmd"].error).toEqual({
      kind: "delete",
      message: "permission denied",
    });
  });
});

describe("writing diagrams to their files", () => {
  let stop;
  beforeEach(async () => {
    await openProjectInTabs();
    stop = startDiskSync({ files });
  });
  afterEach(() => stop());

  it("writes text that parsed, and marks the diagram as synced", async () => {
    await applySource("a.mmd", "nodes A Z", { parse });
    await whenWritten("a.mmd");
    expect(files.contents.get("a.mmd")).toBe("nodes A Z");
    expect(isSyncedWithDisk(state().diagrams["a.mmd"])).toBe(true);
  });

  it("doesn't write text that doesn't parse", async () => {
    await applySource("a.mmd", "broken", { parse });
    await whenWritten("a.mmd");
    expect(files.contents.get("a.mmd")).toBe("nodes A");
    expect(isSyncedWithDisk(state().diagrams["a.mmd"])).toBe(false);
  });

  it("gives the diagram an error when its file can't be written, and doesn't retry that text", async () => {
    let attempts = 0;
    files.write = async () => {
      attempts++;
      throw new Error("disk full");
    };
    await applySource("a.mmd", "nodes A Z", { parse });
    await whenWritten("a.mmd");
    await whenWritten("a.mmd");
    expect(state().diagrams["a.mmd"].error).toEqual({
      kind: "write",
      message: "disk full",
    });
    expect(attempts).toBe(1);
  });
});
