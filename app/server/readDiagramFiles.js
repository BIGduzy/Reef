import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import fg from "fast-glob";

/**
 * Reads every diagram file in a directory and its subdirectories
 *
 * Diagram files are files ending in .mmd. Paths use forward slashes and are relative to the
 * directory. The files are sorted by path, with the files in a directory before its subdirectories.
 * Rejects when the directory doesn't exist.
 *
 * @param {string} dir Directory to read
 * @returns {Promise<{path: string, source: string}[]>}
 */
export async function readDiagramFiles(dir) {
  if (!(await stat(dir)).isDirectory())
    throw new Error(`${dir} is not a directory`);
  const paths = await fg("**/*.mmd", {
    cwd: dir,
    onlyFiles: true,
    ignore: ["**/node_modules/**", "**/.git/**"],
  });
  const files = await Promise.all(
    paths.map(async (path) => ({
      path,
      source: await readFile(join(dir, path), "utf8"),
    })),
  );
  return files.sort((a, b) => comparePaths(a.path, b.path));
}

/**
 * Orders two paths, files in a directory before its subdirectories and by name otherwise
 *
 * @param {string} a First path
 * @param {string} b Second path
 * @returns {number}
 */
function comparePaths(a, b) {
  const dirOf = (path) => path.slice(0, path.lastIndexOf("/") + 1);
  const byName = (x, y) =>
    x.localeCompare(y, undefined, { sensitivity: "base" });
  return dirOf(a) === dirOf(b) ? byName(a, b) : byName(dirOf(a), dirOf(b));
}
