import { readFile } from "node:fs/promises";
import { relative, sep } from "node:path";
import { checkedPath, sourcePath } from "./writeDiagramFiles.js";
import watcher from "@parcel/watcher";

/**
 * Watches the diagram files in a directory and its subdirectories
 *
 * Reports `{ kind: "changed", path, source }` when a diagram file is created or changed, and
 * `{ kind: "removed", path }` when one is deleted. Paths use forward slashes and are relative to
 * the directory. A burst of events for one file, such as an editor saving through a temporary file,
 * is reported once, after the file has been quiet for a moment. A change that repeats the last one
 * reported for the file isn't reported again.
 *
 * @param {string} dir Directory to watch
 * @param {(change: Object) => void} onChange Called with each change
 * @param {Object} [options]
 * @param {number} [options.quietMs] How long a file must be quiet before its change is reported, 100 ms by default
 * @returns {Promise<() => Promise<void>>} Stops watching
 */
export async function watchDiagramFiles(
  dir,
  onChange,
  { quietMs = 100, extensions = [".mmd"], folderEvents = false } = {},
) {
  const timers = new Map();
  // Last change reported for each file, so a late event for the same change isn't reported again.
  const lastReported = new Map();

  // Reports a file as changed with its text, or as removed when it can't be read anymore.
  const report = async (file) => {
    const path = relative(dir, file).split(sep).join("/");
    let change;
    try {
      change = {
        kind: "changed",
        path,
        source: await readFile(
          await checkedPath(dir, path, extensions),
          "utf8",
        ),
      };
    } catch (error) {
      if (error.code !== "ENOENT") return;
      change = { kind: "removed", path };
    }
    const key = JSON.stringify(change);
    if (lastReported.get(path) === key) return;
    lastReported.set(path, key);
    onChange(change);
  };

  const subscription = await watcher.subscribe(
    dir,
    (error, events) => {
      if (error) return;
      for (const event of events) {
        const name = relative(dir, event.path).split(sep).join("/");
        if (folderEvents) {
          if (!sourcePath(name, [""])) continue;
          // A directory swap can replace an entire source tree. Limit the
          // wait even while unrelated files keep changing.
          if (timers.has(dir)) continue;
          timers.set(
            dir,
            setTimeout(() => {
              timers.delete(dir);
              onChange({ kind: "refresh" });
            }, 250),
          );
          continue;
        }
        if (!sourcePath(name, extensions)) continue;
        clearTimeout(timers.get(event.path));
        timers.set(
          event.path,
          setTimeout(() => {
            timers.delete(event.path);
            report(event.path);
          }, quietMs),
        );
      }
    },
    { ignore: ["node_modules", ".git"] },
  );

  return async () => {
    timers.forEach((timer) => clearTimeout(timer));
    await subscription.unsubscribe();
  };
}
