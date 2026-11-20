// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as prettier from "prettier";
import { describe, expect, it } from "vitest";

// Folders and files with the app's own code.
const SOURCE_DIRS = ["src", "server", "bin"];
const SOURCE_FILES = ["vite.config.js"];

/**
 * Every JavaScript, JSX and CSS file in a folder and its subfolders
 *
 * @param {string} dir Folder to search
 * @returns {string[]} Absolute paths of the files
 */
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(jsx?|css)$/.test(entry.name) ? [path] : [];
  });
}

// Each file of the app's own code must be formatted the way Prettier formats it, with the project's Prettier
// settings (if any).
describe("formatting", () => {
  it.each(
    [
      ...SOURCE_DIRS.flatMap((dir) => sourceFiles(join(process.cwd(), dir))),
      ...SOURCE_FILES.map((file) => join(process.cwd(), file)),
    ].map((file) => [relative(process.cwd(), file), file]),
  )("%s is formatted with Prettier", async (_, file) => {
    const options = await prettier.resolveConfig(file);
    const text = readFileSync(file, "utf8");
    expect(await prettier.check(text, { ...options, filepath: file })).toBe(
      true,
    );
  });
});
