import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import express from "express";
import { readDiagramFiles } from "./readDiagramFiles.js";
import {
  createDiagramFile,
  deleteDiagramFile,
  diagramFilePath,
  renameDiagramFile,
  writeDiagramFile,
} from "./writeDiagramFiles.js";
import { watchDiagramFiles } from "./watchDiagramFiles.js";

/**
 * Hash of a diagram file's text
 *
 * @param {string} text Text of the file
 * @returns {string}
 */
const contentHash = (text) => createHash("sha1").update(text).digest("hex");

/**
 * Path of a directory as shown to the user, with the home directory written as ~
 *
 * @param {string} dir Absolute path of the directory
 * @returns {string}
 */
function displayPath(dir) {
  const home = homedir();
  return dir === home || dir.startsWith(`${home}/`)
    ? `~${dir.slice(home.length)}`
    : dir;
}

/**
 * Absolute path of a folder as the user typed it, where ~ is the home directory and a relative
 * path starts from another folder
 *
 * @param {string} typed Path as typed, such as ~/notes, ../docs or /work/docs
 * @param {string} from Folder a relative path starts from
 * @returns {string}
 */
export function typedFolderPath(typed, from) {
  const path = typed.trim();
  if (path === "~") return homedir();
  if (path.startsWith("~/") || path.startsWith("~\\"))
    return join(homedir(), path.slice(2));
  return resolve(from, path);
}

/**
 * Whether a path is a folder that exists
 *
 * @param {string} path Absolute path
 * @returns {Promise<boolean>}
 */
async function isFolder(path) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Routes that let the app read and write the diagrams in the working directory
 *
 * GET /api/project responds with the working directory's path and every diagram file in it, as
 * `{ path, files: [{ path, source }] }`. POST /api/project with `{ path }` makes another folder the
 * working directory and responds the same way for it. The path may start with ~ or be relative to
 * the working directory, and a path that isn't a folder is refused.
 *
 * PUT /api/diagram with `{ path, source }` writes a diagram file. POST /api/diagram with
 * `{ path, source }` creates one and refuses a file that exists. POST /api/diagram/rename with
 * `{ from, to }` renames one and refuses a name that is taken. DELETE /api/diagram with `{ path }`
 * deletes one. Paths are relative to the working directory, and only diagram files in it can be
 * written. A refused or failed request responds with `{ error }`.
 *
 * GET /api/changes is a stream of server-sent events, one for each diagram file changed or deleted
 * outside Reef, as `{ kind: "changed", path, source }` or `{ kind: "removed", path }`. A change to
 * text Reef already knows, such as Reef's own write, isn't sent. The directory is only watched while
 * a client listens. The stream first sends the comment `: watching` once the watch runs, so changes
 * made after it are sent, or `: not watching` when the directory can't be watched.
 *
 * @param {Object} options
 * @param {string} options.workingDir Absolute path of the working directory to start with
 * @returns {express.Router}
 */
export function projectApi({ workingDir: firstDir }) {
  let workingDir = firstDir;
  const router = express.Router();
  router.use(express.json());

  // Runs a request handler and responds with its error (if any).
  const handle = (run) => async (request, response) => {
    try {
      response.json((await run(request.body)) ?? {});
    } catch (error) {
      response.status(error.status ?? 500).json({ error: error.message });
    }
  };

  // Hash of the text Reef knows each diagram file holds, from reading or writing it. A change to
  // that same text is Reef's own and isn't reported.
  const known = new Map();
  const remember = (path, source) => known.set(path, contentHash(source));

  // Reads every diagram file in the working directory, and remembers its text.
  const readProject = async () => {
    const files = await readDiagramFiles(workingDir);
    files.forEach((file) => remember(file.path, file.source));
    return { path: displayPath(workingDir), files };
  };

  router.get("/api/project", handle(readProject));
  router.post(
    "/api/project",
    handle(async ({ path }) => {
      const dir = typedFolderPath(path ?? "", workingDir);
      if (!(await isFolder(dir)))
        throw Object.assign(new Error(`${path} isn't a folder`), {
          status: 404,
        });
      workingDir = dir;
      known.clear();
      // The watch moves along, so listeners get the changes of the new folder.
      if (stopWatching) {
        const stop = await stopWatching;
        await stop?.();
        stopWatching = listeners.size > 0 ? startWatching() : null;
        await stopWatching;
      }
      return readProject();
    }),
  );
  router.put(
    "/api/diagram",
    handle(async ({ path, source }) => {
      await writeDiagramFile(workingDir, path, source);
      remember(path, source);
    }),
  );
  router.post(
    "/api/diagram",
    handle(async ({ path, source }) => {
      await createDiagramFile(workingDir, path, source);
      remember(path, source);
    }),
  );
  router.delete(
    "/api/diagram",
    handle(async ({ path }) => {
      await deleteDiagramFile(workingDir, path);
      known.delete(path);
    }),
  );
  router.post(
    "/api/diagram/rename",
    handle(async ({ from, to }) => {
      await renameDiagramFile(workingDir, from, to);
      known.delete(from);
      remember(to, await readFile(diagramFilePath(workingDir, to), "utf8"));
    }),
  );

  // Clients listening for changes, and the watch that runs while there are any.
  const listeners = new Set();
  let stopWatching = null;

  // Watches the working directory. A directory that can't be watched sends no changes, and says so
  // once.
  const startWatching = () =>
    watchDiagramFiles(workingDir, broadcast).catch((error) => {
      console.error(
        `Reef can't watch ${workingDir} for changes. ${error.message}`,
      );
      return null;
    });

  // Sends a change to every listener, unless it is Reef's own.
  const broadcast = (change) => {
    if (change.kind === "removed") {
      if (!known.has(change.path)) return;
      known.delete(change.path);
    } else {
      if (known.get(change.path) === contentHash(change.source)) return;
      remember(change.path, change.source);
    }
    const message = `data: ${JSON.stringify(change)}\n\n`;
    listeners.forEach((response) => response.write(message));
  };

  router.get("/api/changes", async (request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    listeners.add(response);
    request.on("close", async () => {
      listeners.delete(response);
      if (listeners.size === 0 && stopWatching) {
        const stop = await stopWatching;
        stopWatching = null;
        await stop?.();
      }
    });
    stopWatching ??= startWatching();
    // The stream says it is watching only once the watch runs, so a change made after that is sent.
    const stop = await stopWatching;
    if (!response.destroyed)
      response.write(stop ? ": watching\n\n" : ": not watching\n\n");
  });

  return router;
}
