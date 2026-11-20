import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import express from "express";
import { readDiagramFiles } from "./readDiagramFiles.js";
import {
  createDiagramFile,
  deleteDiagramFile,
  renameDiagramFile,
  writeDiagramFile,
} from "./writeDiagramFiles.js";

// Working directory when none is given.
export const DEFAULT_WORKING_DIR = fileURLToPath(
  new URL("../../docs/architecture", import.meta.url),
);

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
 * Routes that let the app read and write the diagrams in the working directory
 *
 * GET /api/project responds with the working directory's path and every diagram file in it, as
 * `{ path, files: [{ path, source }] }`.
 *
 * PUT /api/diagram with `{ path, source }` writes a diagram file. POST /api/diagram with
 * `{ path, source }` creates one and refuses a file that exists. POST /api/diagram/rename with
 * `{ from, to }` renames one and refuses a name that is taken. DELETE /api/diagram with `{ path }`
 * deletes one. Paths are relative to the working directory, and only diagram files in it can be
 * written. A refused or failed request responds with `{ error }`.
 *
 * @param {Object} options
 * @param {string} options.workingDir Absolute path of the working directory
 * @returns {express.Router}
 */
export function projectApi({ workingDir }) {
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

  router.get(
    "/api/project",
    handle(async () => ({
      path: displayPath(workingDir),
      files: await readDiagramFiles(workingDir),
    })),
  );
  router.put(
    "/api/diagram",
    handle(({ path, source }) => writeDiagramFile(workingDir, path, source)),
  );
  router.post(
    "/api/diagram",
    handle(({ path, source }) => createDiagramFile(workingDir, path, source)),
  );
  router.delete(
    "/api/diagram",
    handle(({ path }) => deleteDiagramFile(workingDir, path)),
  );
  router.post(
    "/api/diagram/rename",
    handle(({ from, to }) => renameDiagramFile(workingDir, from, to)),
  );
  return router;
}
