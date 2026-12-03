import {
  NEW_DIAGRAM_SOURCE,
  directoryOf,
  untitledPath,
  useDiagramStore,
} from "../stores/diagramStore";
import { applySource } from "./applySource";
import { projectFiles } from "./projectFiles";

// HTTP status of a file that already exists.
const CONFLICT = 409;

/**
 * Creates an untitled, empty diagram next to the active diagram, as a new file and a new tab
 *
 * The file is created first, so there is never a tab without a file. A name that is taken on disk
 * is skipped for the next untitled name. The new tab becomes the active one and its name opens for
 * renaming.
 *
 * @param {Object} [options]
 * @param {Object} [options.files] Diagram files to create the file in, the app's diagram files by default
 * @param {(source: string) => Promise<Object>} [options.parse] Parses source text, Mermaid's parser by default
 * @returns {Promise<string>} Path of the new diagram
 */
export async function createDiagram({ files = projectFiles(), parse } = {}) {
  const { diagrams, activeTab, addDiagram } = useDiagramStore.getState();
  const directory = activeTab ? directoryOf(activeTab) : "";
  const taken = Object.keys(diagrams);
  let path = untitledPath(taken, directory);
  for (;;) {
    try {
      await files.create(path, NEW_DIAGRAM_SOURCE);
      break;
    } catch (error) {
      if (error.status !== CONFLICT) throw error;
      taken.push(path);
      path = untitledPath(taken, directory);
    }
  }

  addDiagram(path, NEW_DIAGRAM_SOURCE);
  await applySource(path, NEW_DIAGRAM_SOURCE, { parse });
  return path;
}
