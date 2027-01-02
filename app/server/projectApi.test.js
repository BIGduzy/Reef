// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { projectApi, typedFolderPath } from "./projectApi.js";
import { projectId } from "./writeDiagramFiles.js";
import { readDiagramFiles } from "./readDiagramFiles.js";

let workingDir, storage;

/**
 * Writes a file in the working directory, creating its directories
 *
 * @param {string} path Path relative to the working directory
 * @param {string} text Content of the file
 * @returns {Promise<void>}
 */
async function writeProjectFile(path, text) {
  const file = join(workingDir, path);
  await mkdir(join(file, ".."), { recursive: true });
  await writeFile(file, text);
}

/**
 * Sends a request to the project API for a working directory
 *
 * @param {string} dir Working directory to serve
 * @param {string} method HTTP method
 * @param {string} url URL of the request
 * @param {Object} [body] Body to send as JSON (if any)
 * @returns {Promise<{status: number, body: Object}>}
 */
async function send(dir, method, url, body) {
  const app = express().use(projectApi({ workingDir: dir, storage }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const init = body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project: projectId(dir),
            expected: "pie\n",
            ...body,
          }),
        }
      : { method };
    const response = await fetch(`http://127.0.0.1:${port}${url}`, init);
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

const getProject = (dir) => send(dir, "GET", "/api/project");

beforeAll(async () => {
  storage = await mkdtemp(join(tmpdir(), "reef-api-storage-"));
  workingDir = await mkdtemp(join(tmpdir(), "reef-project-"));
  await writeProjectFile("flows/b.mmd", "flowchart TD\n    B\n");
  await writeProjectFile("a.mmd", "flowchart TD\n    A\n");
  await writeProjectFile("flows/deep/c.mmd", "pie\n");
  await writeProjectFile("Zeta.mmd", "pie\n");
  await writeProjectFile("notes.md", "Not a diagram\n");
  await writeProjectFile("node_modules/pkg/d.mmd", "pie\n");
});
afterAll(() => rm(storage, { recursive: true, force: true }));
afterAll(() => rm(workingDir, { recursive: true, force: true }));

describe("reading diagram files", () => {
  it("reads every .mmd file in the directory and its subdirectories, files before subdirectories", async () => {
    const files = await readDiagramFiles(workingDir);
    expect(files.map((file) => file.path)).toEqual([
      "a.mmd",
      "Zeta.mmd",
      "flows/b.mmd",
      "flows/deep/c.mmd",
    ]);
    expect(files[0].source).toBe("flowchart TD\n    A\n");
  });

  it("rejects a directory that doesn't exist", async () => {
    await expect(
      readDiagramFiles(join(workingDir, "missing")),
    ).rejects.toThrow();
  });
});

describe("the project API", () => {
  it("responds with the working directory's path and its diagram files", async () => {
    const { status, body } = await getProject(workingDir);
    expect(status).toBe(200);
    expect(body.path.endsWith(workingDir.split("/").at(-1))).toBe(true);
    expect(body.files.map((file) => file.path)).toEqual([
      "a.mmd",
      "Zeta.mmd",
      "flows/b.mmd",
      "flows/deep/c.mmd",
    ]);
  });

  it("responds with an error when the working directory can't be read", async () => {
    const { status, body } = await getProject(join(workingDir, "missing"));
    expect(status).toBe(500);
    expect(body.error).toBeTruthy();
  });
});

describe("writing diagram files", () => {
  let dir;
  const read = (path) => readFile(join(dir, path), "utf8");
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "reef-write-"));
    await mkdir(join(dir, "flows"));
    await writeFile(join(dir, "a.mmd"), "pie\n");
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("writes the text of a diagram file", async () => {
    const { status } = await send(dir, "PUT", "/api/diagram", {
      path: "a.mmd",
      source: "flowchart TD\n    A\n",
    });
    expect(status).toBe(200);
    expect(await read("a.mmd")).toBe("flowchart TD\n    A\n");
  });

  it("creates a diagram file, and refuses one that exists", async () => {
    const created = await send(dir, "POST", "/api/diagram", {
      path: "flows/new.mmd",
      source: "pie\n",
    });
    expect(created.status).toBe(200);
    expect(await read("flows/new.mmd")).toBe("pie\n");
    const again = await send(dir, "POST", "/api/diagram", {
      path: "a.mmd",
      source: "other\n",
    });
    expect(again).toEqual({
      status: 409,
      body: { error: "a.mmd already exists" },
    });
    expect(await read("a.mmd")).toBe("pie\n");
  });

  it("renames a diagram file, and refuses a name that is taken or a file that doesn't exist", async () => {
    await writeFile(join(dir, "b.mmd"), "b\n");
    const taken = await send(dir, "POST", "/api/diagram/rename", {
      from: "a.mmd",
      to: "b.mmd",
    });
    expect(taken.status).toBe(409);
    expect(await read("b.mmd")).toBe("b\n");
    const missing = await send(dir, "POST", "/api/diagram/rename", {
      from: "gone.mmd",
      to: "c.mmd",
    });
    expect(missing.status).toBe(409);
    const renamed = await send(dir, "POST", "/api/diagram/rename", {
      from: "a.mmd",
      to: "flows/a.mmd",
    });
    expect(renamed.status).toBe(200);
    expect(await read("flows/a.mmd")).toBe("pie\n");
    const moved = await send(dir, "POST", "/api/diagram/rename", {
      from: "flows/a.mmd",
      to: "new/deeper/a.mmd",
    });
    expect(moved.status).toBe(200);
    expect(await read("new/deeper/a.mmd")).toBe("pie\n");
  });

  it("deletes a diagram file, and refuses one that doesn't exist or isn't a diagram", async () => {
    const deleted = await send(dir, "DELETE", "/api/diagram", {
      path: "a.mmd",
    });
    expect(deleted.status).toBe(200);
    await expect(read("a.mmd")).rejects.toThrow();
    const missing = await send(dir, "DELETE", "/api/diagram", {
      path: "a.mmd",
    });
    expect(missing.status).toBe(409);
    const outside = await send(dir, "DELETE", "/api/diagram", {
      path: "../a.mmd",
    });
    expect(outside.status).toBe(400);
  });

  it("refuses paths outside the working directory, files that aren't diagrams and missing text", async () => {
    for (const [path, source] of [
      ["../escape.mmd", "x"],
      ["/tmp/escape.mmd", "x"],
      ["notes.md", "x"],
      ["a.mmd", undefined],
    ]) {
      const { status } = await send(dir, "PUT", "/api/diagram", {
        path,
        source,
      });
      expect(status).toBe(400);
    }
    expect(await read("a.mmd")).toBe("pie\n");
  });
});

describe("the change stream", () => {
  beforeEach(async () => {
    workingDir = await mkdtemp(join(tmpdir(), "reef-changes-"));
  });

  afterEach(async () => {
    await rm(workingDir, { recursive: true, force: true });
  });

  it("says it is watching only once a change right after it comes through", async () => {
    const app = express().use(projectApi({ workingDir, storage }));
    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const controller = new AbortController();
    try {
      const { port } = server.address();
      const response = await fetch(`http://127.0.0.1:${port}/api/changes`, {
        signal: controller.signal,
      });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      const readUntil = async (part) => {
        while (!text.includes(part))
          text += decoder.decode((await reader.read()).value);
      };
      await readUntil(": watching");
      await writeProjectFile("new.mmd", "pie\n");
      await readUntil('"path":"new.mmd"');
      expect(text).toContain('"kind":"changed"');
    } finally {
      controller.abort();
      server.closeAllConnections();
      server.close();
    }
  });
});

describe("switching the working directory", () => {
  let otherDir;

  beforeEach(async () => {
    workingDir = await mkdtemp(join(tmpdir(), "reef-first-"));
    otherDir = await mkdtemp(join(tmpdir(), "reef-other-"));
    await writeProjectFile("first.mmd", "pie\n");
    await writeFile(join(otherDir, "other.mmd"), "flowchart TD\n    A\n");
  });

  afterEach(async () => {
    await rm(workingDir, { recursive: true, force: true });
    await rm(otherDir, { recursive: true, force: true });
  });

  it("reads a typed path from the home directory, the working directory or the root", () => {
    expect(typedFolderPath("~", "/work")).toBe(homedir());
    expect(typedFolderPath(" ~/notes ", "/work")).toBe(
      join(homedir(), "notes"),
    );
    expect(typedFolderPath("../docs", "/work/app")).toBe(join("/work", "docs"));
    expect(typedFolderPath("/srv/diagrams", "/work")).toBe("/srv/diagrams");
  });

  it("reads the diagrams of the new folder, watches it and refuses a path that isn't a folder", async () => {
    const app = express().use(projectApi({ workingDir, storage }));
    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const controller = new AbortController();
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const response = await fetch(`${base}/api/changes`, {
        signal: controller.signal,
      });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      const readUntil = async (part) => {
        while (!text.includes(part))
          text += decoder.decode((await reader.read()).value);
      };
      await readUntil(": watching");

      const open = (path) =>
        fetch(`${base}/api/project`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path }),
        });
      const missing = await open("nowhere");
      expect(missing.status).toBe(404);
      expect(await missing.json()).toEqual({ error: "nowhere isn't a folder" });

      const opened = await open(`../${otherDir.split("/").at(-1)}`);
      expect((await opened.json()).files).toEqual([
        { path: "other.mmd", source: "flowchart TD\n    A\n" },
      ]);
      const project = await (await fetch(`${base}/api/project`)).json();
      expect(project.files.map((file) => file.path)).toEqual(["other.mmd"]);

      await writeFile(join(otherDir, "added.mmd"), "pie\n");
      await readUntil('"path":"added.mmd"');
    } finally {
      controller.abort();
      server.closeAllConnections();
      server.close();
    }
  });
});
