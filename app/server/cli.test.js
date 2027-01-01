// @vitest-environment node
import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { cliOptions, DEFAULT_PORT } from "./cliOptions.js";
import { listen } from "./listen.js";
import { browserCommands } from "./openBrowser.js";

describe("options of the reef command", () => {
  it("reads the current folder on the default port and opens the browser", () => {
    expect(cliOptions([], { cwd: "/work/project" })).toEqual({
      dir: "/work/project",
      port: DEFAULT_PORT,
      isPortFixed: false,
      open: true,
      help: false,
      version: false,
    });
  });

  it("reads a folder relative to the current folder", () => {
    expect(cliOptions(["docs"], { cwd: "/work/project" }).dir).toBe(
      "/work/project/docs",
    );
  });

  it("uses only the port given with --port or PORT", () => {
    expect(cliOptions(["--port", "5000"], { cwd: "/" })).toMatchObject({
      port: 5000,
      isPortFixed: true,
    });
    expect(cliOptions([], { cwd: "/", env: { PORT: "6000" } })).toMatchObject({
      port: 6000,
      isPortFixed: true,
    });
  });

  it("doesn't open the browser with --no-open", () => {
    expect(cliOptions(["--no-open"], { cwd: "/" }).open).toBe(false);
  });

  it("exports without needing a server port", () => {
    const options = cliOptions(["export", "docs/a.mmd", "--fragment"], {
      cwd: "/work",
      env: { PORT: "invalid" },
    });
    expect(options).toEqual({ diagram: "/work/docs/a.mmd", fragment: true });
  });

  it.each([
    ["export"],
    ["export", "docs"],
    ["export", "a.mmd", "b.mmd"],
    ["export", "a.mmd", "-o", "a.mmd"],
    ["export", "a.mmd", "--port", "4000"],
    ["export", "a.mmd", "--layout", "other"],
    ["--layout", "tala"],
    ["docs", "--fragment"],
  ])("rejects invalid arguments %s", (...args) => {
    expect(() => cliOptions(args, { cwd: "/" })).toThrow();
  });

  it.each(["dagre", "tala", "radial", "tidy-tree"])(
    "takes the %s layout",
    (layout) => {
      const args = ["export", "a.mmd", "--layout", layout];
      expect(cliOptions(args, { cwd: "/" }).layout).toBe(layout);
    },
  );

  it("asks for the version with --version or -v", () => {
    expect(cliOptions(["--version"], { cwd: "/" }).version).toBe(true);
    expect(cliOptions(["-v"], { cwd: "/" }).version).toBe(true);
  });

  it("refuses an unknown option, a port that isn't a number and a second folder", () => {
    expect(() => cliOptions(["--nope"], { cwd: "/" })).toThrow();
    expect(() => cliOptions(["--port", "abc"], { cwd: "/" })).toThrow(
      "abc isn't a port number",
    );
    expect(() => cliOptions(["a", "b"], { cwd: "/" })).toThrow();
  });
});

describe("opening the browser", () => {
  const url = "http://127.0.0.1:4321";

  it("uses xdg-open on Linux", () => {
    expect(browserCommands(url, { platform: "linux", isWsl: false })).toEqual([
      { command: "xdg-open", args: [url] },
    ]);
  });

  it("opens the Windows browser from WSL, through wslview or else Windows' start command", () => {
    expect(browserCommands(url, { platform: "linux", isWsl: true })).toEqual([
      { command: "wslview", args: [url] },
      { command: "cmd.exe", args: ["/c", "start", url] },
    ]);
  });

  it("uses the start command on Windows", () => {
    expect(browserCommands(url, { platform: "win32", isWsl: false })).toEqual([
      { command: "cmd", args: ["/c", "start", url] },
    ]);
  });
});

describe("listening on a free port", () => {
  const servers = [];
  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map((s) => new Promise((done) => s.close(done))),
    );
  });

  /**
   * Port that something else listens on
   *
   * @returns {Promise<number>}
   */
  const takenPort = () =>
    new Promise((resolve) => {
      const server = createServer();
      servers.push(server);
      server.listen(0, "127.0.0.1", () => resolve(server.address().port));
    });

  it("moves on to the next port when the first one is taken", async () => {
    const taken = await takenPort();
    const { server, port } = await listen(() => {}, {
      host: "127.0.0.1",
      port: taken,
    });
    servers.push(server);
    expect(port).toBeGreaterThan(taken);
  });

  it("fails when a fixed port is taken", async () => {
    const taken = await takenPort();
    await expect(
      listen(() => {}, { host: "127.0.0.1", port: taken, isPortFixed: true }),
    ).rejects.toMatchObject({ code: "EADDRINUSE" });
  });
});
