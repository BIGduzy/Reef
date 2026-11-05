// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as prettier from "prettier";
import { describe, expect, it } from "vitest";

const SOURCE_DIR = join(process.cwd(), "src");

/**
 * Every JavaScript and JSX file in a folder and its subfolders
 *
 * @param {string} dir Folder to search
 * @returns {string[]} Absolute paths of the files
 */
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.jsx?$/.test(entry.name) ? [path] : [];
  });
}

// Each source file must be formatted the way Prettier formats it, with the project's Prettier
// settings (if any).
describe("formatting", () => {
  it.each(
    sourceFiles(SOURCE_DIR).map((file) => [
      relative(process.cwd(), file),
      file,
    ]),
  )("%s is formatted with Prettier", async (_, file) => {
    const options = await prettier.resolveConfig(file);
    const text = readFileSync(file, "utf8");
    expect(await prettier.check(text, { ...options, filepath: file })).toBe(
      true,
    );
  });
});
