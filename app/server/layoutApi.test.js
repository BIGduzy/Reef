// @vitest-environment node
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { layoutApi, runTala } from "./layoutApi.js";

// Stands in for the reef-tala program. It gives the graph back, or does what the graph says.
const PROGRAM = `#!${process.execPath}
const { writeFileSync } = require("node:fs");
let text = "";
process.stdin.on("data", (part) => (text += part)).on("end", () => {
  const graph = JSON.parse(text);
  if (graph.hang) {
    writeFileSync(graph.hang, String(process.pid));
    setInterval(() => {}, 1000);
  } else if (graph.fail) {
    console.error(graph.fail);
    process.exitCode = 1;
  } else process.stdout.write(JSON.stringify({ laidOut: graph }));
});
`;

let folder;
let program;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "reef-tala-"));
  program = join(folder, "tala.cjs");
  writeFileSync(program, PROGRAM);
  chmodSync(program, 0o755);
});

afterAll(() => rmSync(folder, { recursive: true }));

/**
 * Sends a request to the layout routes
 *
 * @param {(() => string)|null} talaPath Finds the program (if any)
 * @param {string} path Path of the request
 * @param {Object} [init] Options for fetch
 * @returns {Promise<{status: number, body: Object}>}
 */
async function request(talaPath, path, init) {
  const server = express().use(layoutApi({ talaPath })).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}${path}`,
      init,
    );
    const isJson = response.headers.get("content-type")?.includes("json");
    return { status: response.status, body: isJson && (await response.json()) };
  } finally {
    server.close();
  }
}

const post = (graph, more) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(graph),
  ...more,
});

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe("a Reef without TALA", () => {
  it("offers no layout engines and has no route for TALA", async () => {
    expect((await request(null, "/api/layout")).body).toEqual({ engines: [] });
    const refused = await request(null, "/api/layout/tala", post({}));
    expect(refused.status).toBe(404);
  });
});

// Windows can't run a script as a program.
describe.skipIf(process.platform === "win32")("a Reef with TALA", () => {
  const tala = () => program;

  it("offers TALA and gives back what the program made of the graph", async () => {
    expect((await request(tala, "/api/layout")).body.engines).toEqual(["tala"]);
    const graph = { nodes: [{ id: "Größe" }] };
    expect(await request(tala, "/api/layout/tala", post(graph))).toEqual({
      status: 200,
      body: { laidOut: graph },
    });
  });

  it("answers with the first line of the program's reason when it fails", async () => {
    const graph = { fail: "no route\ngoroutine 1" };
    expect(await request(tala, "/api/layout/tala", post(graph))).toEqual({
      status: 500,
      body: { error: "no route" },
    });
  });

  it("answers with an error when the program is gone", async () => {
    const gone = () => join(folder, "gone");
    const { status, body } = await request(gone, "/api/layout/tala", post({}));
    expect(status).toBe(500);
    expect(body.error).toContain("ENOENT");
  });

  it("stops the program when the request is given up", async () => {
    const started = join(folder, "started");
    const controller = new AbortController();
    const given = request(
      tala,
      "/api/layout/tala",
      post({ hang: started }, { signal: controller.signal }),
    );
    given.catch(() => {});
    await vi.waitFor(
      () =>
        expect(
          existsSync(started) && Number(readFileSync(started, "utf8")),
        ).toBeTruthy(),
      { timeout: 5000 },
    );
    const pid = Number(readFileSync(started, "utf8"));
    expect(isRunning(pid)).toBe(true);
    controller.abort();
    await expect(given).rejects.toThrow();
    await vi.waitFor(() => expect(isRunning(pid)).toBe(false), {
      timeout: 5000,
    });
  });

  it("stops a layout that takes too long", async () => {
    await expect(
      runTala(program, { hang: join(folder, "slow") }, { timeout: 300 }),
    ).rejects.toThrow("TALA took longer than 0.3 seconds");
  });
});
