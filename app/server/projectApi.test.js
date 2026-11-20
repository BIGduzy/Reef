// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectApi } from "./projectApi.js";
import { readDiagramFiles } from "./readDiagramFiles.js";

let workingDir;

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
 * Responds to GET /api/project for a working directory
 *
 * @param {string} dir Working directory to serve
 * @returns {Promise<{status: number, body: Object}>}
 */
async function getProject(dir) {
  const app = express().use(projectApi({ workingDir: dir }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/project`);
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

beforeAll(async () => {
  workingDir = await mkdtemp(join(tmpdir(), "reef-project-"));
  await writeProjectFile("flows/b.mmd", "flowchart TD\n    B\n");
  await writeProjectFile("a.mmd", "flowchart TD\n    A\n");
  await writeProjectFile("flows/deep/c.mmd", "pie\n");
  await writeProjectFile("Zeta.mmd", "pie\n");
  await writeProjectFile("notes.md", "Not a diagram\n");
  await writeProjectFile("node_modules/pkg/d.mmd", "pie\n");
});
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
