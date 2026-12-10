// Checks that the reef program built for this platform starts and works on its own. It runs the
// program in an empty temp folder with one diagram, loads the page, one of the app's scripts and
// the diagram, and sees a new diagram file arrive through the file watcher.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
 * @param {string} file File name the change is for
 * @param {() => void} change Makes the change once the stream is open
 * @returns {Promise<void>}
 */
async function expectChange(file, change) {
  const response = await fetch(`${BASE}/api/changes`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  const timeout = setTimeout(
    () => fail(`no change for ${file} came through`),
    10000,
  );
  // The stream says when the watch runs. A change made before that could be missed.
  while (!text.includes(": watching")) {
    const { value, done } = await reader.read();
    if (done) fail("the change stream closed");
    text += decoder.decode(value);
    if (text.includes(": not watching"))
      fail("the program can't watch the folder");
  }
  change();
  while (!text.includes(`"path":"${file}"`)) {
    const { value, done } = await reader.read();
    if (done) fail("the change stream closed");
    text += decoder.decode(value);
  }
  clearTimeout(timeout);
  await reader.cancel();
}

const folder = mkdtempSync(join(tmpdir(), "reef-check-"));
writeFileSync(join(folder, "one.mmd"), "flowchart TD\n    A --> B\n");
const program = spawn(PROGRAM, ["--no-open", "--port", String(PORT)], {
  cwd: folder,
  stdio: "inherit",
});
program.once("error", (error) => fail(error.message));

try {
  const page = await (await fetchWhenUp("/")).text();
  if (!page.includes('<div id="root">')) fail("the page isn't the app");
  const script = page.match(/assets\/[^"]+\.js/)?.[0];
  if (!script) fail("the page names no script");
  const scriptResponse = await fetchWhenUp(`/${script}`);
  if (!scriptResponse.ok) fail(`${script} answered ${scriptResponse.status}`);
  const project = await (await fetchWhenUp("/api/project")).json();
  if (!project.files.some((f) => f.path === "one.mmd"))
    fail("the diagram in the folder wasn't read");
  await expectChange("two.mmd", () =>
    writeFileSync(join(folder, "two.mmd"), 'pie\n    "a" : 1\n'),
  );
  console.log("Program check passed");
} finally {
  program.kill();
  // Windows can hold on to the folder a moment after the program stops, and a folder left in the
  // temp folder doesn't make the check fail.
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
}
