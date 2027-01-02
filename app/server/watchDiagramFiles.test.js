// @vitest-environment node
import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { projectId } from "./writeDiagramFiles.js";
import { projectApi } from "./projectApi.js";
import { watchDiagramFiles } from "./watchDiagramFiles.js";

let dir, storage;
beforeEach(async () => {
  storage = await mkdtemp(join(tmpdir(), "reef-watch-storage-"));
  dir = await mkdtemp(join(tmpdir(), "reef-watch-"));
  await mkdir(join(dir, "flows"));
  await writeFile(join(dir, "a.mmd"), "pie\n");
});
afterEach(() => rm(storage, { recursive: true, force: true }));
afterEach(() => rm(dir, { recursive: true, force: true }));

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Waits until a list holds an item that matches
 *
 * @param {Object[]} items List that fills up over time
 * @param {(item: Object) => boolean} matches Whether an item is the one to wait for
 * @returns {Promise<Object>} The item
 */
async function waitForItem(items, matches) {
  for (let waited = 0; waited < 3000; waited += 25) {
    const item = items.find(matches);
    if (item) return item;
    await pause(25);
  }
  throw new Error(`Nothing arrived, only ${JSON.stringify(items)}`);
}

describe("watching diagram files", () => {
  let stop;
  const changes = [];
  beforeEach(async () => {
    changes.length = 0;
    stop = await watchDiagramFiles(dir, (change) => changes.push(change), {
      quietMs: 50,
    });
  });
  afterEach(() => stop());

  it("reports a diagram file that is created or changed, with its text and path", async () => {
    await writeFile(join(dir, "flows/b.mmd"), "flowchart TD\n    B\n");
    expect(await waitForItem(changes, (c) => c.path === "flows/b.mmd")).toEqual(
      {
        kind: "changed",
        path: "flows/b.mmd",
        source: "flowchart TD\n    B\n",
      },
    );
  });

  it("reports a deleted diagram file as removed", async () => {
    await unlink(join(dir, "a.mmd"));
    expect(await waitForItem(changes, (c) => c.path === "a.mmd")).toEqual({
      kind: "removed",
      path: "a.mmd",
    });
  });

  it("reports a burst of writes to one file once, with the last text, and ignores other files", async () => {
    await writeFile(join(dir, "a.mmd"), "pie\n  one\n");
    await writeFile(join(dir, "a.mmd"), "pie\n  two\n");
    await writeFile(join(dir, "notes.txt"), "not a diagram\n");
    await waitForItem(changes, (c) => c.path === "a.mmd");
    await pause(200);
    expect(changes).toEqual([
      { kind: "changed", path: "a.mmd", source: "pie\n  two\n" },
    ]);
  });
});

describe("the change stream", () => {
  let server;
  let base;
  let reader;
  const received = [];

  beforeEach(async () => {
    received.length = 0;
    const app = express().use(projectApi({ workingDir: dir, storage }));
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
    await fetch(`${base}/api/project`);
    const response = await fetch(`${base}/api/changes`);
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    (async () => {
      for (;;) {
        const { value, done } = await reader.read().catch(() => ({
          done: true,
        }));
        if (done) return;
        for (const line of decoder.decode(value).split("\n")) {
          if (line.startsWith("data: "))
            received.push(JSON.parse(line.slice(6)));
        }
      }
    })();
    // Gives the watcher a moment to start.
    await pause(200);
  });
  afterEach(async () => {
    await reader.cancel();
    server.close();
  });

  it("sends a change made outside Reef", async () => {
    await writeFile(join(dir, "a.mmd"), "pie\n  outside\n");
    expect(await waitForItem(received, (c) => c.path === "a.mmd")).toEqual({
      kind: "changed",
      path: "a.mmd",
      source: "pie\n  outside\n",
    });
  });

  it("sends a save to a second window", async () => {
    await fetch(`${base}/api/diagram`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project: projectId(dir),
        expected: "pie\n",
        path: "a.mmd",
        source: "pie\n  own\n",
      }),
    });
    await pause(500);
    expect(received).toEqual([
      { kind: "changed", path: "a.mmd", source: "pie\n  own\n" },
    ]);
  });
});

it("refreshes a model even during a constant stream of unrelated writes", async () => {
  const events = [];
  const stop = await watchDiagramFiles(dir, (e) => events.push(e), {
    extensions: [".c4"],
    folderEvents: true,
  });
  try {
    await writeFile(join(dir, "model.c4"), "model {}");
    for (let i = 0; i < 20 && !events.length; i++) {
      await writeFile(join(dir, "busy.log"), String(i));
      await pause(40);
    }
    expect(events).toContainEqual({ kind: "refresh" });
  } finally {
    await stop();
  }
});
