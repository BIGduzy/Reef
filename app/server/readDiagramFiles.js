import { readFile, realpath, stat } from "node:fs/promises";
import { checkedPath, sourcePath } from "./writeDiagramFiles.js";
import { join, relative, sep } from "node:path";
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
export async function readDiagramFiles(dir, extensions = [".mmd"]) {
  if (!(await stat(dir)).isDirectory())
    throw new Error(`${dir} is not a directory`);
  const standalone = extensions.length === 1 && extensions[0] === ".mmd";
  if (standalone) dir = await realpath(dir);
  const paths = await fg(
    extensions.map((ext) => "**/*" + ext),
    {
      followSymbolicLinks: false,
      cwd: dir,
      onlyFiles: !standalone,
      objectMode: true,
      ignore: [
        "**/node_modules/**",
        "**/.git/**",
        ...(standalone
          ? []
          : [
              "**/dist/**",
              "**/build/**",
              "**/vendor/**",
              "**/coverage/**",
              "**/out/**",
            ]),
      ],
    },
  );
  const files = await Promise.all(
    paths
      .filter(({ path }) => sourcePath(path, extensions))
      .map(async ({ path, dirent }) => {
        let target = path;
        if (standalone && dirent.isSymbolicLink()) {
          // Follow only aliases of diagrams already inside the opened folder.
          const real = await realpath(join(dir, path)).catch(() => null);
          if (!real) return null;
          target = relative(dir, real).split(sep).join("/");
          if (!sourcePath(target, extensions) || !(await stat(real)).isFile())
            return null;
        } else if (!dirent.isFile()) return null;
        const source = await readFile(
          await checkedPath(dir, target, extensions),
          "utf8",
        );
        return { path, source };
      }),
  );
  return files.filter(Boolean).sort((a, b) => comparePaths(a.path, b.path));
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
