import { useDiagramStore } from "../stores/diagramStore";
import { serverRequest } from "./serverRequest";

/**
 * Diagram files in the working directory, read and written through the local Reef server
 *
 * Paths are relative to the working directory.
 */
const client = crypto.randomUUID();
const send = (url, method, body) =>
  serverRequest(url, {
    method,
    body: { ...body, project: useDiagramStore.getState().project },
    client,
  });

export const serverFiles = {
  read: () => serverRequest("/api/project"),
  open: (path) => send("/api/project", "POST", { path }),
  save: (expected, changes) => send("/api/files", "PUT", { expected, changes }),
  create: (path, source) => send("/api/diagram", "POST", { path, source }),
  watch: (onChange) => {
    const events = new EventSource("/api/changes?client=" + client);
    events.onmessage = (event) => onChange(JSON.parse(event.data));
    return () => events.close();
  },
  remove: (path, expected) =>
    send("/api/diagram", "DELETE", { path, expected }),
  rename: (from, to, expected) =>
    send("/api/diagram/rename", "POST", { from, to, expected }),
};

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
