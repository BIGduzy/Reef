// @vitest-environment node
import { get } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  chmod,
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
  symlink,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import express from "express";
import { fileTransactions, projectId } from "./writeDiagramFiles.js";
import { projectApi } from "./projectApi.js";

let dir, storage, root;
const entries = [
  { path: "a.c4", before: "a", text: "A" },
  { path: "b.likec4", before: "b", text: "B" },
];
const authorize = async () => {};
const extensions = [".c4", ".likec4"];
const read = (path) => readFile(join(dir, path), "utf8");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "reef-save-"));
  dir = join(root, "workspace");
  storage = join(root, "recovery");
  await mkdir(dir);
  for (const entry of entries)
    await writeFile(join(dir, entry.path), entry.before);
});
afterEach(() => rm(root, { recursive: true, force: true }));

it("recovers both sources when a process exits between file replacements", async () => {
  const module = new URL("./writeDiagramFiles.js", import.meta.url).href;
  const script = `
    import {fileTransactions} from ${JSON.stringify(module)};
    const tx=fileTransactions(${JSON.stringify(dir)}, ${JSON.stringify(extensions)},{
      storage:${JSON.stringify(storage)},afterWrite:()=>process.exit(23)
    });
    await tx.write(${JSON.stringify(entries)},async()=>{});
  `;
  await expect(
    promisify(execFile)(process.execPath, [
      "--input-type=module",
      "-e",
      script,
    ]),
  ).rejects.toMatchObject({ code: 23 });
  expect(await read("a.c4")).toBe("A");
  expect(await read("b.likec4")).toBe("b");
  expect((await readdir(dir)).sort()).toEqual(["a.c4", "b.likec4"]);
  const journal = join(storage, projectId(dir), "pending.json");
  if (process.platform !== "win32")
    expect((await stat(journal)).mode & 0o077).toBe(0);
  const tx = fileTransactions(dir, extensions, { storage });
  await tx.recover(authorize);
  await tx.recover(authorize);
  expect(await read("a.c4")).toBe("a");
  expect((await readdir(dir)).sort()).toEqual(["a.c4", "b.likec4"]);
  await tx.write(entries, authorize);
  expect(await read("b.likec4")).toBe("B");
});

it("preserves an uncoordinated writer between two files and restores the first one", async () => {
  const tx = fileTransactions(dir, extensions, {
    storage,
    afterWrite: () => writeFile(join(dir, "b.likec4"), "external"),
  });
  await expect(tx.write(entries, authorize)).rejects.toMatchObject({
    status: 409,
  });
  expect(await read("a.c4")).toBe("a");
  expect(await read("b.likec4")).toBe("external");
});

it("will not recover or replace a live editor's transaction", async () => {
  const other = fileTransactions(dir, extensions, { storage });
  const tx = fileTransactions(dir, extensions, {
    storage,
    afterWrite: async (path) => {
      if (path !== "a.c4") return;
      await expect(other.recover(authorize)).rejects.toMatchObject({
        status: 409,
      });
      await expect(
        other.write(entries.slice(1), authorize),
      ).rejects.toMatchObject({ status: 409 });
      expect(await read("a.c4")).toBe("A");
    },
  });
  await tx.write(entries, authorize);
  expect(await readdir(join(storage, projectId(dir)))).toEqual([]);
});

it("refuses a stale revision without touching another file", async () => {
  await writeFile(join(dir, "b.likec4"), "external");
  const tx = fileTransactions(dir, extensions, { storage });
  await expect(tx.write(entries, authorize)).rejects.toMatchObject({
    status: 409,
  });
  expect(await read("a.c4")).toBe("a");
});

it("checks origin, paths, authorization, project and the whole revision on the server", async () => {
  for (const folder of [
    "Collected",
    "node_modules",
    "dist",
    ".lighthouse-test",
    "build",
  ]) {
    await mkdir(join(dir, folder));
    await writeFile(join(dir, folder, "x.c4"), "generated");
  }
  await symlink(root, join(dir, "escape"), "dir");
  await symlink(join(dir, "a.c4"), join(dir, "link.c4"));
  const bridge = {
    sources: { extensions },
    call: async (method, params) => {
      if (method === "documents")
        return [{ id: "model", paths: Object.keys(params.files) }];
      if (method === "authorize")
        return params.paths.some((path) => path.startsWith("Collected/"))
          ? { refused: "Generated" }
          : {};
      if (method === "validate")
        return Object.values(params.files).includes("invalid")
          ? [{ message: "Invalid model" }]
          : [];
      throw new Error("Unexpected bridge call");
    },
  };
  const app = express().use(projectApi({ workingDir: dir, bridge, storage }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const request = (url, body, headers = {}, method = "PUT") =>
    fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    expect(
      (await request("/api/project", { path: ".." }, {}, "POST")).status,
    ).toBe(403);
    expect(
      (await request("/api/diagram", { path: "a.mmd", source: "" })).status,
    ).toBe(403);
    expect(
      (await request("/api/bridge", { method: "authorize" }, {}, "POST"))
        .status,
    ).toBe(400);
    expect(
      (
        await fetch(base + "/api/project", {
          headers: { origin: "http://example.test" },
        })
      ).status,
    ).toBe(403);
    for (const host of ["other.test", "localhost:8"]) {
      const status = await new Promise((resolve, reject) =>
        get(base + "/api/project", { headers: { host } }, (res) => {
          res.resume();
          resolve(res.statusCode);
        }).on("error", reject),
      );
      expect(status).toBe(403);
    }
    const project = await (await fetch(base + "/api/project")).json();
    expect(project.documents[0].paths.sort()).toEqual([
      "Collected/x.c4",
      "a.c4",
      "b.likec4",
    ]);
    const expected = Object.fromEntries(
      project.files.map((f) => [f.path, f.source]),
    );
    const save = (path, text, prev = expected) =>
      request("/api/files", {
        project: project.project,
        expected: prev,
        changes: [{ path, text }],
      });
    for (const path of [
      "../outside.c4",
      "/tmp/x.c4",
      "escape/path.c4",
      "link.c4",
      "dist/new.c4",
      "a.js",
      ".lighthouse-work/new.c4",
      "Collected/x.c4",
    ])
      expect([400, 403]).toContain((await save(path, "updated")).status);
    expect((await save("a.c4", "invalid")).status).toBe(422);
    expect(
      (await save("a.c4", "updated", { ...expected, "b.likec4": "old" }))
        .status,
    ).toBe(409);
    expect((await save("a.c4", "updated")).status).toBe(200);
    expect((await save("a.c4", "window two")).status).toBe(409);
    expect(await read("a.c4")).toBe("updated");
  } finally {
    server.close();
  }
});

it("recovers after the OS has reused the journal owner's PID", async () => {
  const folder = join(storage, projectId(dir));
  await mkdir(folder, { recursive: true });
  const pending = join(folder, "pending.json");
  await writeFile(
    pending,
    JSON.stringify({
      id: crypto.randomUUID(),
      pid: process.pid,
      identity: "previous boot",
      entries,
    }),
  );
  await fileTransactions(dir, extensions, { storage }).recover(authorize);
  expect(await readdir(folder)).toEqual([]);
});

it("reports the recovery record and leaves a concurrent edit intact", async () => {
  const tx = fileTransactions(dir, extensions, {
    storage,
    afterWrite: async () => {
      await writeFile(join(dir, "a.c4"), "external");
      throw new Error("interrupted");
    },
  });
  await expect(tx.write(entries, authorize)).rejects.toThrow(
    /preserved newer edits.*conflict\.json/,
  );
  expect(await read("a.c4")).toBe("external");
  const folder = join(storage, projectId(dir));
  const [record] = await readdir(folder);
  expect(
    JSON.parse(await readFile(join(folder, record), "utf8")).entries[0].before,
  ).toBe("a");
});

it.skipIf(process.platform === "win32")(
  "respects the umask for new sources and preserves existing permissions",
  async () => {
    await chmod(join(dir, "a.c4"), 0o660);
    const tx = fileTransactions(dir, extensions, { storage });
    await tx.write(
      [...entries, { path: "model/new.c4", before: null, text: "new" }],
      authorize,
    );
    const mode = async (name) => (await stat(join(dir, name))).mode & 0o777;
    expect(await mode("a.c4")).toBe(0o660);
    expect(await mode("model/new.c4")).toBe(0o666 & ~process.umask());
    expect(await mode("model")).toBe(0o777 & ~process.umask());
  },
);

it("stages beside sources when bind mounts share a device but links fail with EXDEV", async () => {
  vi.resetModules();
  vi.doMock("node:fs/promises", async (original) => {
    const fs = await original();
    return {
      ...fs,
      link: async (from, to) => {
        if (from.startsWith(storage) !== to.startsWith(storage))
          throw Object.assign(new Error("across mounts"), { code: "EXDEV" });
        return fs.link(from, to);
      },
    };
  });
  try {
    const module = await import("./writeDiagramFiles.js");
    const tx = module.fileTransactions(dir, extensions, { storage });
    await tx.write(
      [...entries, { path: "new.c4", before: null, text: "new" }],
      authorize,
    );
    expect(await read("a.c4")).toBe("A");
    expect(await read("new.c4")).toBe("new");
    expect((await readdir(dir)).sort()).toEqual(["a.c4", "b.likec4", "new.c4"]);
  } finally {
    vi.doUnmock("node:fs/promises");
    vi.resetModules();
  }
});

it("shows standalone Mermaid diagrams under build directories and safe links", async () => {
  const names = ["build", "out", "vendor", "coverage", "dist"];
  for (const name of names) {
    await mkdir(join(dir, name));
    await writeFile(join(dir, name, "a.mmd"), "pie");
  }
  const link = join(root, "alias");
  await symlink(dir, link, "dir");
  await symlink(join(dir, "build/a.mmd"), join(dir, "linked.mmd"));
  await writeFile(join(root, "private.mmd"), "private");
  await symlink(join(root, "private.mmd"), join(dir, "outside.mmd"));
  const expected = [...names.map((n) => n + "/a.mmd"), "linked.mmd"];
  if (process.platform !== "win32") {
    await writeFile(join(dir, "diagram:1.mmd"), "pie");
    expected.push("diagram:1.mmd");
  }
  const app = express().use(projectApi({ workingDir: link, storage }));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/project",
    );
    const project = await response.json();
    expect(project.project).toBe(projectId(dir));
    expect(project.files.map((f) => f.path).sort()).toEqual(expected.sort());
  } finally {
    server.close();
  }
});

it("refuses a read-only source before changing any other file", async () => {
  const name = join(dir, "b.likec4");
  await chmod(name, 0o444);
  try {
    const tx = fileTransactions(dir, extensions, { storage });
    await expect(tx.write(entries, authorize)).rejects.toMatchObject({
      status: 403,
    });
    expect(await read("a.c4")).toBe("a");
    expect(await read("b.likec4")).toBe("b");
  } finally {
    await chmod(name, 0o644);
  }
});
