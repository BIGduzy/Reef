import { useDiagramStore } from "../stores/diagramStore";
import { applySource } from "./applySource";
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
  const { setProject, setProjectError } = useDiagramStore.getState();
  let project;
  try {
    project = await files.read();
  } catch (error) {
    setProjectError(error.message);
    return;
  }

  setProject(project.path, project.files);
  await Promise.all(
    project.files.map((file) => applySource(file.path, file.source, { parse })),
  );
}
