// Checks that the reef program built for this platform starts and works on its own. It runs the
// program in an empty temp folder with one diagram, loads the page, one of the app's scripts and
// the diagram, exports the diagram, sees a new diagram file arrive through the file watcher, and
// lays a graph out with TALA when that was built.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { builtTalaPath } from "./builtTala.js";
import { programName } from "./programName.js";

const PROGRAM = fileURLToPath(
  new URL(
    `../out/${programName(process.platform, process.arch)}`,
    import.meta.url,
  ),
);
const PORT = 4987;
const BASE = `http://127.0.0.1:${PORT}`;

/**
 * Stops the check with a message
 *
 * @param {string} message What went wrong
 * @returns {never}
 */
function fail(message) {
  console.error(`Program check failed. ${message}`);
  process.exit(1);
}

/**
 * Response to a request, retried while the program is still starting
 *
 * @param {string} path Path to request
 * @returns {Promise<Response>}
 */
async function fetchWhenUp(path) {
  for (let tries = 0; tries < 50; tries++) {
    try {
      return await fetch(`${BASE}${path}`);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  return fail(`${BASE}${path} didn't answer`);
}

/**
 * Waits for a change to a file to come through the program's change stream
 *
 * A watcher can say it runs a moment before it sees changes, as on Windows, so the change is made
 * again with new text each second until one comes through.
 *
 * @param {string} file File name the change is for
 * @param {(attempt: number) => void} change Makes the change, with new text for each attempt
 * @returns {Promise<void>}
 */
async function expectChange(file, change) {
  const response = await fetch(`${BASE}/api/changes`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const deadline = Date.now() + 10000;
  let text = "";
  let reading = null;

  // Reads the stream until it holds the text or the time runs out, and says whether it does.
  const readUntil = async (part, until) => {
    while (!text.includes(part)) {
      const left = until - Date.now();
      if (left <= 0) return false;
      reading ??= reader.read();
      const result = await Promise.race([
        reading,
        new Promise((resolve) => setTimeout(resolve, left)),
      ]);
      if (!result) return false;
      reading = null;
      if (result.done) fail("the change stream closed");
      text += decoder.decode(result.value);
      if (text.includes(": not watching"))
        fail("the program can't watch the folder");
    }
    return true;
  };

  if (!(await readUntil(": watching", deadline)))
    fail("the change stream never said it was watching");
  for (let attempt = 1; ; attempt++) {
    if (Date.now() >= deadline) fail(`no change for ${file} came through`);
    change(attempt);
    const isThrough = await readUntil(
      `"path":"${file}"`,
      Math.min(deadline, Date.now() + 1000),
    );
    if (isThrough) {
      if (attempt > 1)
        console.log(`The change came through on write ${attempt}.`);
      break;
    }
  }
  await reader.cancel();
}

/**
 * Checks that the program lays a graph out with TALA, when TALA was built to go into it
 *
 * @returns {Promise<void>}
 */
async function expectTala() {
  const { engines } = await (await fetch(`${BASE}/api/layout`)).json();
  if (!builtTalaPath()) return;
  if (!engines.includes("tala")) fail("the program has no TALA");
  const size = { width: 160, height: 56 };
  const response = await fetch(`${BASE}/api/layout/tala`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      direction: "down",
      nodes: ["a", "b"].map((id) => ({ id, ...size })),
      edges: [{ id: "a-b", source: "a", target: "b" }],
    }),
  });
  const laidOut = await response.json();
  if (!response.ok) fail(`TALA answered ${laidOut.error}`);
  if (laidOut.edges[0].points.length < 2) fail("TALA drew no line");
}

const folder = mkdtempSync(join(tmpdir(), "reef-check-"));
writeFileSync(join(folder, "one.mmd"), "flowchart TD\n    A --> B\n");
const program = spawn(PROGRAM, ["--no-open", "--port", String(PORT)], {
  cwd: folder,
  stdio: "inherit",
});
program.once("error", (error) => fail(error.message));

try {
  const layout = builtTalaPath() ? "tala" : "dagre";
  const html = execFileSync(
    PROGRAM,
    ["export", "one.mmd", "--layout", layout, "--lavish"],
    {
      cwd: folder,
      encoding: "utf8",
      timeout: 10000,
    },
  );
  if (
    !html.includes('data-diagram="one.mmd"') ||
    !html.includes("window.lavish.queuePrompt") ||
    !html.includes(`data-layout="${layout}"`) ||
    !html.includes('class="graph-node-label"') ||
    !html.includes('marker-end="url(#reef-')
  )
    fail("the diagram wasn't exported as HTML");
  const page = await (await fetchWhenUp("/")).text();
  if (!page.includes('<div id="root">')) fail("the page isn't the app");
  const script = page.match(/assets\/[^"]+\.js/)?.[0];
  if (!script) fail("the page names no script");
  const scriptResponse = await fetchWhenUp(`/${script}`);
  if (!scriptResponse.ok) fail(`${script} answered ${scriptResponse.status}`);
  const project = await (await fetchWhenUp("/api/project")).json();
  if (!project.files.some((f) => f.path === "one.mmd"))
    fail("the diagram in the folder wasn't read");
  await expectChange("two.mmd", (attempt) =>
    writeFileSync(join(folder, "two.mmd"), `pie\n    "a" : ${attempt}\n`),
  );
  await expectTala();
  console.log("Program check passed");
} finally {
  program.kill();
  // Windows can hold on to the folder a moment after the program stops, and a folder left in the
  // temp folder doesn't make the check fail.
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
}
