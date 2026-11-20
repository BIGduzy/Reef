import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import express from "express";
import { readDiagramFiles } from "./readDiagramFiles.js";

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
 * Routes that let the app read the diagrams in the working directory
 *
 * GET /api/project responds with the working directory's path and every diagram file in it, as
 * `{ path, files: [{ path, source }] }`. Nothing is written.
 *
 * @param {Object} options
 * @param {string} options.workingDir Absolute path of the working directory
 * @returns {express.Router}
 */
export function projectApi({ workingDir }) {
  const router = express.Router();
  router.get("/api/project", async (_request, response) => {
    try {
      const files = await readDiagramFiles(workingDir);
      response.json({ path: displayPath(workingDir), files });
    } catch (error) {
      response.status(500).json({ error: error.message });
    }
  });
  return router;
}
