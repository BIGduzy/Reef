import { serverRequest } from "./serverRequest";

/**
 * Diagram files in the working directory, read and written through the local Reef server
 *
 * Paths are relative to the working directory.
 */
export const serverFiles = {
  /**
   * Reads the working directory's path and every diagram file in it
   *
   * @returns {Promise<{path: string, files: {path: string, source: string}[]}>}
   */
  read: () => serverRequest("/api/project"),

  /**
   * Makes another folder the working directory and reads it, and rejects with status 404 when it
   * isn't a folder
   *
   * @param {string} path Path of the folder as typed, which may start with ~ or be relative to the working directory
   * @returns {Promise<{path: string, files: {path: string, source: string}[]}>}
   */
  open: (path) =>
    serverRequest("/api/project", { method: "POST", body: { path } }),

  /**
   * Writes the text of a diagram file
   *
   * @param {string} path Path of the diagram file
   * @param {string} source Text to write
   * @returns {Promise<void>}
   */
  write: (path, source) =>
    serverRequest("/api/diagram", { method: "PUT", body: { path, source } }),

  /**
   * Creates a diagram file, and rejects with status 409 when it already exists
   *
   * @param {string} path Path of the diagram file
   * @param {string} source Text of the new file
   * @returns {Promise<void>}
   */
  create: (path, source) =>
    serverRequest("/api/diagram", { method: "POST", body: { path, source } }),

  /**
   * Listens for diagram files that change outside Reef
   *
   * The connection to the server reconnects by itself when it drops.
   *
   * @param {(change: Object) => void} onChange Called with `{ kind: "changed", path, source }` or `{ kind: "removed", path }`
   * @returns {() => void} Stops listening
   */
  watch: (onChange) => {
    const events = new EventSource("/api/changes");
    events.onmessage = (event) => onChange(JSON.parse(event.data));
    return () => events.close();
  },

  /**
   * Deletes a diagram file
   *
   * @param {string} path Path of the diagram file
   * @returns {Promise<void>}
   */
  remove: (path) =>
    serverRequest("/api/diagram", { method: "DELETE", body: { path } }),

  /**
   * Renames a diagram file, and rejects with status 409 when the new name is taken
   *
   * @param {string} from Path of the diagram file
   * @param {string} to New path of the diagram file
   * @returns {Promise<void>}
   */
  rename: (from, to) =>
    serverRequest("/api/diagram/rename", {
      method: "POST",
      body: { from, to },
    }),
};

// Diagram files the app reads and writes. Tests use files in memory instead.
let files = serverFiles;

/**
 * Diagram files the app reads and writes
 *
 * @returns {Object} Files with the same functions as serverFiles
 */
export function projectFiles() {
  return files;
}

/**
 * Makes the app read and write other diagram files, such as files in memory in a test
 *
 * @param {Object} replacement Files with the same functions as serverFiles
 * @returns {void}
 */
export function setProjectFiles(replacement) {
  files = replacement;
}
