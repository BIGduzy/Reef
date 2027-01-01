import { useDiagramStore } from "../stores/diagramStore";
import { whenEdited } from "./applyGraphEdit";
import { applySource } from "./applySource";
import { whenWritten } from "./diskSync";
import { projectFiles } from "./projectFiles";

/**
 * Opens the diagrams of the working directory
 *
 * Every diagram file gets a tab and its source is applied. When the working directory can't be
 * read, the project gets that error instead.
 *
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to read, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function openProject({ files = projectFiles(), parse } = {}) {
  let project;
  try {
    project = await files.read();
  } catch (error) {
    useDiagramStore.getState().setProjectError(error.message);
    return;
  }
  await loadProject(project, parse);
}

/**
 * Opens the diagrams of another folder, which becomes the working directory
 *
 * The diagrams of the current folder are closed, along with their tabs and reviews, once every
 * change is written to its file. Rejects with the reason when the folder can't be opened, and
 * then the current folder stays open.
 *
 * @param {string} path Path of the folder as typed, which may start with ~ or be relative to the working directory
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to read, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<void>}
 */
export async function switchProject(
  path,
  { files = projectFiles(), parse } = {},
) {
  await whenEdited();
  const { diagrams } = useDiagramStore.getState();
  await Promise.all(Object.keys(diagrams).map(whenWritten));
  await loadProject(await files.open(path), parse);
}

/**
 * Loads a project's diagrams into the app and applies each source
 *
 * @param {{path: string, files: {path: string, source: string}[]}} project Working directory and its diagram files
 * @param {(source: string) => Promise<Object>} [parse] Parses source text
 * @returns {Promise<void>}
 */
async function loadProject(project, parse) {
  useDiagramStore.getState().setProject(project.path, project.files);
  await Promise.all(
    project.files.map((file) => applySource(file.path, file.source, { parse })),
  );
}
