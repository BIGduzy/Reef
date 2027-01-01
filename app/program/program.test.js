// @vitest-environment node
import express from "express";
import { describe, expect, it } from "vitest";
import { appAssets } from "./appAssets.js";
import { existsSync, readFileSync } from "node:fs";
import { TALA_NOTICES } from "./builtTala.js";
import { programFile, programName } from "./programName.js";

describe("name of the reef program", () => {
  it("names the program after the platform and processor", () => {
    expect(programName("linux", "x64")).toBe("reef-linux-x64");
    expect(programName("linux", "arm64")).toBe("reef-linux-arm64");
    expect(programName("win32", "x64")).toBe("reef-windows-x64.exe");
  });
});

describe("name of a program that comes with Reef", () => {
  it("only ends in .exe on Windows", () => {
    expect(programFile("reef-tala", "linux")).toBe("reef-tala");
    expect(programFile("reef-tala", "win32")).toBe("reef-tala.exe");
  });
});

// Only runs where TALA is built, see npm run build:tala.
describe.skipIf(!existsSync(TALA_NOTICES))(
  "licenses of the code in TALA",
  () => {
    it("say where the source code of the D2 it is built from is", () => {
      const notices = readFileSync(TALA_NOTICES, "utf8");
      const goModule = readFileSync(
        new URL("../../tala/go.mod", import.meta.url),
        "utf8",
      );
      const [, version] = /d2lang\/d2 (v\S+)/.exec(goModule);
      expect(notices).toContain(
        `https://github.com/d2lang/d2/tree/${version}\n`,
      );
      expect(notices).toContain("Mozilla Public License Version 2.0");
    });
  },
);

describe("serving the app from the program's assets", () => {
  const assets = {
    "app/index.html": "<html></html>",
    "app/assets/main.js": "console.log(1)",
  };
  const readAsset = (key) => {
    if (!(key in assets)) throw new Error(`No asset ${key}`);
    return new TextEncoder().encode(assets[key]).buffer;
  };

  /**
   * Response of an app that serves the assets, and answers 404 for the rest
   *
   * @param {string} path Path to request
   * @returns {Promise<Response>}
   */
  async function request(path) {
    const app = express().use(appAssets(readAsset));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    try {
      return await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    } finally {
      server.close();
    }
  }

  it("serves the page for / and each file by its path, with its type", async () => {
    const page = await request("/");
    expect(page.headers.get("content-type")).toMatch(/text\/html/);
    expect(await page.text()).toBe("<html></html>");
    const script = await request("/assets/main.js");
    expect(script.headers.get("content-type")).toMatch(/javascript/);
    expect(await script.text()).toBe("console.log(1)");
  });

  it("leaves a path without an asset to the next handler", async () => {
    expect((await request("/nope.js")).status).toBe(404);
  });
});
