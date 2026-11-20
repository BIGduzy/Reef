import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";

/**
 * Reads the working directory's diagrams from the local Reef server
 *
 * @returns {Promise<{path: string, files: {path: string, source: string}[]}>}
 */
export async function readProjectFromServer() {
  const response = await fetch("/api/project");
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? response.statusText);
  return body;
}

/**
 * Opens the diagrams of the working directory
 *
 * Every diagram file gets a tab and its source is applied. When the working directory can't be
 * read, the project gets that error instead.
 *
 * @param {Object} [options]
 * @param {() => Promise<Object>} [options.read] Reads the working directory, from the local Reef server by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function openProject({
  read = readProjectFromServer,
  parse,
} = {}) {
  const { setProject, setProjectError } = useDiagramStore.getState();
  let project;
  try {
    project = await read();
  } catch (error) {
    setProjectError(error.message);
    return;
  }

  setProject(
    project.path,
    project.files.map((file) => file.path),
  );
  await Promise.all(
    project.files.map((file) => applySource(file.path, file.source, { parse })),
  );
}
